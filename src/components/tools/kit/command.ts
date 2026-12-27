/** 从应用的组件实例关系查找当前公开的 Controller 方法。 */
import { task } from '@edsolater/fnkit'
import { untrack, val } from '@/foundation'
import { applicationRoot, type KitInstanceNode } from './kitContext'

export interface CommandOptions {
  /** 按方法声明的顺序传入实参。 */
  args?: readonly unknown[]
}

/**
 * 按当前组件顺序排列同层匹配项，列表重排后下标仍对应当前项。
 * @param nodes - 同一层中匹配了本段名称的实例
 * @returns 按位置从前到后排列的实例，不改变传入数组
 * @example
 * sortByPosition([second, first]) // 当 first 位于 second 之前时，返回 [first, second]
 */
function sortByPosition(nodes: KitInstanceNode[]) {
  if (nodes.length < 2) return nodes
  return nodes
    .map(node => ({ node, position: node.position() }))
    .sort(
      // 从外层到内层，第一个不同的位置决定先后。
      (a, b) => {
        for (let i = 0; i < a.position.length; i++) {
          if (a.position[i] !== b.position[i]) return a.position[i] - b.position[i]
        }
        return 0
      },
    )
    .map(({ node }) => node)
}

/**
 * 按名称在最近的匹配层定位组件，或在整个应用内查找唯一 ID。
 * @param parent - 名称查找的起点。按 ID 查找时传入应用根，根本身也参与匹配
 * @param address - 供报错使用的完整命令和当前地址段
 * @param name - 区分大小写的组件名、别名或去掉井号的 ID
 * @param index - 同层匹配项从零开始的序号。省略时要求唯一
 * @param byId - 是否按 ID 查找。此时不接受序号
 * @returns 命中的实例，找不到时返回 undefined。重名未指定序号、序号越界或 ID 重复时抛错
 * @example
 * findComponent(card, '命令 Card.Button[1].click 的地址段 Button[1]', 'Button', 1, false) // 卡片内最近一层的第二个按钮
 */
function findComponent(
  parent: KitInstanceNode,
  address: string,
  name: string,
  index: number | undefined,
  byId: boolean,
): KitInstanceNode | undefined {
  let level = byId ? [parent] : [...parent.children]
  let found: KitInstanceNode | undefined
  for (; level.length; level = level.flatMap(node => [...node.children])) {
    const matches = level.filter(
      // 同一个实例即使声明了多个 ID，也只匹配一次。
      node => {
        if (!byId) return node.name === name || val(node.input.name) === name
        const id = val(node.input.id)
        return Array.isArray(id) ? id.some(value => String(value) === name) : id !== undefined && String(id) === name
      },
    )
    if (!matches.length) continue
    if (index !== undefined) {
      if (index >= matches.length) throw new Error(`${address} 下标越界`)
      return sortByPosition(matches)[index]
    }
    if (found || matches.length > 1) throw new Error(`${address} 组件不唯一`)
    if (!byId) return matches[0]
    found = matches[0]
  }
  return found
}

/**
 * 解析一个地址段，只有首段能用井号按 ID 直达组件。
 * @param part - 点号之间的原文
 * @param first - 当前段是否位于命令开头
 * @param address - 格式错误时显示的命令和地址段
 * @returns 名称、可选的同名序号和是否按 ID 查找
 */
function parseSegment(part: string, first: boolean, address: string) {
  const match = /^(#?)([A-Za-z0-9_$-]+)(?:\[(\d+)\])?$/.exec(part)
  if (!match || (match[1] && (!first || match[3]))) throw new Error(`${address} 格式错误`)
  const [, prefix, name, ordinal] = match
  return { name, byId: !!prefix, index: ordinal === undefined ? undefined : Number(ordinal) }
}

/**
 * 从应用根逐段查找，优先读取当前控制器的自有成员，只调用终点方法。
 * @param expression - 包含目标方法的完整命令
 * @param args - 按声明顺序传给方法的实参
 * @returns 方法的原始返回值。路径无效或终点不可调用时抛错
 * @example
 * invokeCommand('Button.setStatus', ['loading', true]) // 让唯一匹配的按钮进入加载状态
 */
function invokeCommand(expression: string, args: readonly unknown[]): unknown {
  if (!applicationRoot) throw new Error(`命令 ${expression} 缺少 UIKitRoot`)
  let instance: KitInstanceNode | undefined = applicationRoot
  let target = instance.controller
  const parts = expression.split('.')
  for (const [i, part] of parts.entries()) {
    const address = `命令 ${expression} 的地址段 ${part}`
    const { name, byId, index } = parseSegment(part, i === 0, address)
    if (!byId && index === undefined && target !== null && typeof target === 'object' && Object.hasOwn(target, name)) {
      const member = Reflect.get(target, name)
      if (i === parts.length - 1 && typeof member === 'function') return Reflect.apply(member, target, args)
      target = member
      instance = undefined
      continue
    }
    instance = instance && findComponent(instance, address, name, index, byId)
    if (!instance) throw new Error(`${address} 未找到`)
    target = instance.controller
  }
  throw new Error(`命令 ${expression} 的终点 ${parts.at(-1)} 不可调用`)
}

/**
 * 从当前 UIKitRoot 逐段匹配组件和控制器成员，立即启动任务。
 * @param expression - 点分地址，末段为公开方法
 * @param options - 实参列表或包含 args 的配置
 * @returns 本次执行的 TaskResult，可直接等待业务结果
 * @example
 * await runCommand('Card.Button[0].click')
 * await runCommand('#save.setStatus', { args: ['loading', true] })
 */
export const runCommand = task(
  // 参数和目标状态都只在执行时读取，避免调用方订阅这些变化。
  (_context, expression: string, options: CommandOptions | readonly unknown[] = {}) => untrack(
    // 数组简写和配置对象共用同一条调用路径。
    () => {
      const args = Array.isArray(options) ? options : (options as CommandOptions).args
      return invokeCommand(expression, args ?? [])
    },
  ),
)
