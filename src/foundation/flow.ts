/** 将来源保留到条件与列表的渲染边界，分支和条目作用域仍由 Solid 管理。 */
import { For as nativeFor, Show as nativeShow, type Accessor, type Element } from 'solid-js'
import { val } from './createState/tools/val'
import type { Source } from './createState/source'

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
  // 通过代理读取属性，不改原 props，也不提前读取子项或 fallback。
  const nativeProps = new Proxy({}, {
    get: (_, key) => key === 'each' ? val(props.each) : Reflect.get(props, key),
    has: (_, key) => key in props,
  })
  // 原生三个类型重载共用同一运行入口，keyed 与 children 原样转交。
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
  const nativeProps = new Proxy({}, {
    get: (_, key) => key === 'when' ? val(props.when) : Reflect.get(props, key),
    has: (_, key) => key in props,
  })
  return nativeShow(nativeProps as Parameters<typeof nativeShow>[0])
}
