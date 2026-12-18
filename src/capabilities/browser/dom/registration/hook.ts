/**
 * 描述全局 DOM 节点应该挂到哪里。
 * 调用方可以直接给 body / head，也可以给现成容器，或者延迟解析容器。
 */
import { result } from '@edsolater/fnkit'

/**
 * 选择节点的挂载位置。
 * @returns 挂载容器，尚未就绪时可返回空值
 */
type DOMRegisterTarget =
  'head' | 'body' | ParentNode | (() => ParentNode | null | undefined)

/**
 * registry 内部保存的挂载记录。
 */
type DOMRegisterEntry = {
  /** 当前被复用的真实 DOM 节点。 */
  element: HTMLElement

  /** 当前有多少消费者正在共享这一个节点。 */
  consumers: number
}

/**
 * useDOMRegisterer 的配置项。
 */
type UseDOMRegistererOptions<TagName extends keyof HTMLElementTagNameMap> = {
  /**
   * 全局节点的唯一标识。
   * 相同 id 会复用同一个 DOM 节点，并累加 consumers。
   */
  id: string

  /** 要创建的 DOM 标签名，例如 style、script 或 meta。 */
  tagName: TagName

  /**
   * 节点要插入到哪个容器。
   * 默认是 head；也可以显式指定 body、现成 ParentNode，或一个延迟解析函数。
   */
  target?: DOMRegisterTarget

  /**
   * 每次成功注册都调用。新节点在插入前调用，复用时直接在已有节点上调用。
   * 可在这里更新文本和属性。
   * @param element - 本次新建或复用的节点
   */
  setup?: (element: HTMLElementTagNameMap[TagName]) => void
}

// 同一模块里的调用按 id 共用节点，跨组件树也能复用。
const domRegisterRegistry = new Map<string, DOMRegisterEntry>()

/**
 * 找到要挂载节点的容器。
 * @param target - 挂载位置或提供容器的函数
 * @returns 目标容器，找不到时为 null
 */
function resolveDOMRegisterTarget(
  target: DOMRegisterTarget | undefined,
): ParentNode | null {
  if (typeof document === 'undefined') {
    return null
  }

  if (target === undefined || target === 'head') {
    return document.head
  }

  if (target === 'body') {
    return document.body
  }

  return result(target) ?? null
}

/**
 * 按 id 共用 DOM 节点。
 * 调用 register 注册，调用 unregister 解除注册。
 * 每次注册成功都会调用 setup，包括复用节点时。
 * @param arg1 - 节点标识、标签、挂载位置和注册回调
 * @returns 注册和注销方法
 * @example
 * useDOMRegisterer({ id: 'theme', tagName: 'style', target: 'head' }).register() // 挂载或复用样式节点
 */
export function useDOMRegisterer<TagName extends keyof HTMLElementTagNameMap>({
  id,
  tagName,
  target,
  setup,
}: UseDOMRegistererOptions<TagName>) {
  /**
   * 首次注册时创建并挂载节点，之后复用。每次注册成功都调用 setup。
   * @returns 已注册的元素，找不到容器时为 undefined
   * @example
   * register() // 已有同名节点时复用它
   */
  const register = () => {
    const existingEntry = domRegisterRegistry.get(id) as
      DOMRegisterEntry | undefined

    if (existingEntry !== undefined) {
      existingEntry.consumers += 1
      setup?.(existingEntry.element as HTMLElementTagNameMap[TagName])
      return existingEntry.element as HTMLElementTagNameMap[TagName]
    }

    const mountTarget = resolveDOMRegisterTarget(target)

    if (mountTarget === null) {
      return undefined
    }

    const element = document.createElement(tagName)

    setup?.(element)
    mountTarget.append(element)

    domRegisterRegistry.set(id, {
      element,
      consumers: 1,
    })

    return element
  }

  /** 减少一次引用，最后一个使用者退出时移除节点。 */
  const unregister = () => {
    const existingEntry = domRegisterRegistry.get(id)

    if (existingEntry === undefined) {
      return
    }

    existingEntry.consumers = Math.max(0, existingEntry.consumers - 1)

    if (existingEntry.consumers) return

    existingEntry.element.remove()
    domRegisterRegistry.delete(id)
  }

  return {
    register,
    unregister,
  }
}
