/**
 * 将组件、外部事件和插件的登记交给同一个实例。
 * 同名成员按登记时间覆盖，来源撤回后恢复仍然有效的上一次声明。
 */
import { getOrInsert, isFunction } from '@edsolater/fnkit'
import { createRenderEffect, onCleanup } from '@/foundation'
import { toListenerDiscriptorPairs, type EventListeners } from '../../Piv/on/event-declarations'
import { bindPluginMembers } from '../propsDeclaration/plugins'

/** 只有这些事件需要让浏览器真正执行操作，通知由原监听器接收。 */
type NativeAction = 'focus' | 'blur' | 'click'

/** 本层外部输入提供默认动作。只更新最早的登记位置，不抢占后续成员。 */
function eventMembers(keys: string[], read: (key: string) => unknown, native: (name: NativeAction) => void) {
  const members: Record<string, unknown> = Object.create(null)
  for (const key of keys) {
    const input = read(key)
    if (key !== 'on') {
      const name = key[2].toLowerCase() + key.slice(3)
      if (name !== 'click' && name !== 'focus' && name !== 'blur') {
        if (isFunction(input)) members[name] = input
        continue
      }
      if (input != null) members[name] = () => native(name)
      continue
    }
    const callbacks = new Map<string, ((...args: any[]) => unknown)[]>()
    for (const [name, listener] of toListenerDiscriptorPairs(input as EventListeners)) {
      if (name === 'click' || name === 'focus' || name === 'blur') {
        members[name] = () => native(name)
      } else {
        getOrInsert(callbacks, name, () => []).push(listener.callback)
      }
    }
    for (const [name, group] of callbacks) {
      members[name] = group.length === 1 ? group[0] : (...args: unknown[]) => {
        for (const callback of group) callback(...args)
      }
    }
  }
  return members
}

/** 组件与插件共享登记逻辑。保留 getter、Task 和状态对象的身份。 */
export function bindControllerMembers(
  controller: object,
  input: object,
  read: (key: string) => unknown,
  pluginLayers: (() => object | undefined)[],
) {
  const keys = Object.keys(input).filter(key => key === 'on' || /^on[A-Z]/.test(key))
  let element: HTMLElement | undefined
  // 没有外部贡献时沿用原有登记路径。
  if (!keys.length && !pluginLayers.length) return {
    addController(members: object) {
      Object.defineProperties(controller, Object.getOwnPropertyDescriptors(members))
    },
    receiveElement: undefined,
  }
  const entries = new Map<object, object>()
  const defaults = {}
  // 固定默认项的位置，即使第一次解析结果为空。
  if (keys.length) entries.set(defaults, {})

  /** 只重算本次来源涉及的成员，未变化的登记保持先后次序。 */
  function update(source: object, members?: object) {
    const previous = entries.get(source)
    if (members) entries.set(source, members)
    else entries.delete(source)
    const layers = [...entries.values()].reverse()
    for (const key of new Set([...Reflect.ownKeys(previous ?? {}), ...Reflect.ownKeys(members ?? {})])) {
      if (key === 'props') continue
      const current = layers.find(layer => Object.hasOwn(layer, key))
      if (current) {
        Object.defineProperty(controller, key, { ...Object.getOwnPropertyDescriptor(current, key), configurable: true })
      } else Reflect.deleteProperty(controller, key)
    }
  }

  if (keys.length) createRenderEffect(
    () => eventMembers(keys, read, name => element?.[name]()),
    members => update(defaults, members),
  )

  /** 每次调用占一个登记位置，撤回时只移除这一次。 */
  function addController(members: object) {
    const source = {}
    update(source, members)
    return () => update(source)
  }
  if (pluginLayers.length) bindPluginMembers(pluginLayers, addController)
  onCleanup(() => {
    element = undefined
    for (const source of entries.keys()) update(source)
  })
  return {
    addController: (members: object) => { addController(members) },
    receiveElement: keys.length ? (root: HTMLElement) => { element = root } : undefined,
  }
}
