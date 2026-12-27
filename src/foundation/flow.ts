/** 将来源保留到条件与列表的渲染边界，分支和条目作用域仍由 Solid 管理。 */
import { For as nativeFor, Show as nativeShow, type Accessor, type Element } from 'solid-js'
import { val } from './createState/tools/val'
import type { Source } from './createState/source'

/** 同一列表的条目共享声明位置，条目顺序由原生下标决定。 */
type Position = { parent?: Position; slot: number; index: Accessor<number> }
let current: Position | undefined
let nextSlot = 0

/**
 * 记录组件的声明位置，供同名实例排序。
 * @returns 读取位置序列的函数，每次调用都取当前的列表下标
 */
export function capturePosition() {
  const slot = nextSlot++
  const position = current
  return () => {
    const path = [slot]
    for (let item = position; item; item = item.parent) path.unshift(item.slot, item.index())
    return path
  }
}

/**
 * 给列表或条件分支预留一个位置，稍后出现的内容仍排在后续兄弟之前。
 * @returns 在指定下标处创建内容的函数，创建结束后恢复外层位置
 * @example
 * const renderAt = createBranchRenderer()
 * const position = renderAt(() => 2, capturePosition)
 * position().at(-2) // 2，即这项在列表中的下标
 */
function createBranchRenderer() {
  const parent = current
  const slot = nextSlot++
  return <T>(index: Accessor<number>, render: () => T) => {
    const previous = current
    current = { parent, slot, index }
    try {
      return render()
    } finally {
      current = previous
    }
  }
}

/** 继承原生函数子项约定：无参数函数不是条件值接收器。 */
type NonZeroParams<T extends (...args: never[]) => unknown> = Parameters<T>['length'] extends 0 ? never : T

/**
 * 直接接收列表 Source，在原生列表计算读取时取得当前可用值。
 * keyed、条目身份、索引和清理沿用原生 For，见 [来源渲染示例](./SPEC.md#来源渲染)。
 * @param props - 列表来源、渲染函数和备用内容
 * @returns 逐项渲染的结果，列表为空时显示备用内容
 * @example
 * function TaskList() {
 *   const items = createState(['核对输入', '完成提交'])
 *   return <For each={items}>{item => <span>{item}</span>}</For>
 * }
 */
export function For<T extends readonly unknown[], U extends Element>(props: {
  each: Source<T | undefined | null | false>
  fallback?: Element
  keyed?: true
  /**
   * 渲染列表项。
   * @param item - 当前条目
   * @param index - 读取当前下标
   * @returns 该项的内容
   */
  children: (item: T[number], index: Accessor<number>) => U
}): Element
export function For<T extends readonly unknown[], U extends Element>(props: {
  each: Source<T | undefined | null | false>
  fallback?: Element
  keyed: false
  /**
   * 渲染固定位置的列表项。
   * @param item - 读取该位置的条目
   * @param index - 固定下标
   * @returns 该位置的内容
   */
  children: (item: Accessor<T[number]>, index: number) => U
}): Element
export function For<T extends readonly unknown[], U extends Element>(props: {
  each: Source<T | undefined | null | false>
  fallback?: Element
  /**
   * 提取列表项的身份。
   * @param item - 当前条目
   * @returns 用于复用条目的键
   */
  keyed: (item: T[number]) => unknown
  /**
   * 渲染按键复用的列表项。
   * @param item - 读取当前条目
   * @param index - 读取当前下标
   * @returns 该项的内容
   */
  children: (item: Accessor<T[number]>, index: Accessor<number>) => U
}): Element
// 按列表来源逐项渲染，列表为空时显示备用内容
export function For(props: {
  each: Source<readonly unknown[] | undefined | null | false>
  fallback?: Element
  /**
   * 提取列表项的身份。
   * @param item - 当前条目
   * @returns 用于复用条目的键
   */
  keyed?: boolean | ((item: never) => unknown)
  children: unknown
}): Element {
  const render = createBranchRenderer()
  /**
   * 在条目当前位置创建子内容。
   * @param value - 原生 For 交付的条目或读取函数
   * @param index - 条目的固定下标或随重排更新的下标读取函数
   * @returns 用户为该条目创建的内容
   */
  const renderItem = (value: unknown, index: number | Accessor<number>) => render(
    typeof index === 'number' ? () => index : index,
    () => (props.children as (value: unknown, index: unknown) => Element)(value, index),
  )
  // 通过代理读取属性，不改原 props，也不提前读取子项或 fallback。
  const nativeProps = new Proxy({}, {
    // 列表项与空列表的占位内容共用列表的声明位置。
    get: (_, key) => {
      if (key === 'each') return val(props.each)
      if (key === 'children') return renderItem
      if (key === 'fallback') return render(() => 0, () => props.fallback)
      return Reflect.get(props, key)
    },
    has: (_, key) => key in props,
  })
  // 原生三个类型重载共用同一运行入口。
  return nativeFor(nativeProps as Parameters<typeof nativeFor>[0])
}

/**
 * 直接接收条件 Source，在原生条件计算读取时取得当前可用值。
 * 未选中分支不预读，keyed 与函数子项沿用原生 Show，见 [来源渲染示例](./SPEC.md#来源渲染)。
 * @param props - 条件来源、子内容和备用内容
 * @returns 当前条件对应的内容
 * @example
 * function Visibility() {
 *   const visible = createState(false)
 *   return <Show when={visible} fallback={<span>未开启</span>}><span>已开启</span></Show>
 * }
 */
export function Show<T>(props: {
  when: Source<T | undefined | null | false>
  keyed: true
  fallback?: Element
  children: Element
}): Element
export function Show<T, F extends (item: NonNullable<T>) => Element>(props: {
  when: Source<T | undefined | null | false>
  keyed: true
  fallback?: Element
  children: NonZeroParams<F>
}): Element
export function Show<T>(props: {
  when: Source<T | undefined | null | false>
  keyed?: false
  fallback?: Element
  children: Element
}): Element
export function Show<T, F extends (item: Accessor<NonNullable<T>>) => Element>(props: {
  when: Source<T | undefined | null | false>
  keyed?: false
  fallback?: Element
  children: NonZeroParams<F>
}): Element
// 根据条件切换子内容和备用内容
export function Show(props: {
  when: Source<unknown>
  keyed?: boolean
  fallback?: Element
  children: unknown
}): Element {
  const render = createBranchRenderer()
  const nativeProps = new Proxy({}, {
    // 条件切换时让两侧内容占据同一位置，保留函数子项的延迟调用。
    get: (_, key) => {
      if (key === 'when') return val(props.when)
      if (key === 'fallback') return render(() => 0, () => props.fallback)
      if (key !== 'children') return Reflect.get(props, key)
      const child = render(() => 0, () => props.children)
      return typeof child === 'function' && child.length > 0
        ? (value: unknown) => render(() => 0, () => child(value))
        : child
    },
    has: (_, key) => key in props,
  })
  return nativeShow(nativeProps as Parameters<typeof nativeShow>[0])
}
