/**
 * 离散标识状态与操作器。
 *
 * 负责标识的设置、循环切换和派生匹配，不负责标识对应的业务动作。
 *
 * 让标识状态通过 UIKit 的 State 统一读取。
 */
import { source, createState, val, type State} from '@/foundation'
import { createMatcher, type MatcherOperator } from './matcher'
import type { PresentPrimitive, Primitive } from '@edsolater/fnkit'

/**
 * 读取或切换当前标识，例如尺寸 sm、md、lg。
 */
export interface IdentOperator<
  Ident extends Primitive,
> extends MatcherOperator<Ident> {
  /**
   * 初始 ident。
   *
   * 重置时回到这个值。
   */
  initialIdent: Ident

  /**
   * 直接设置标识，无需提供候选列表。
   * @param ident - 要选中的标识
   */
  set: (ident: Ident) => void

  /**
   * 恢复到 initialIdent。
   */
  reset: () => void
}

export interface CycleIdentOperator<
  Ident extends PresentPrimitive,
> extends IdentOperator<Ident> {
  /**
   * 传入 idents 列表后，用 to 选中指定项。
   * @param ident - 要选中的标识
   */
  to: (ident: Ident) => void

  /**
   * 可循环切换的 ident 列表。
   */
  idents: [Ident, ...Ident[]]

  /**
   * 循环切换到下一个 ident。
   * 如果当前 ident 是 idents 中的最后一个，就切换到第一个。
   * 如果当前 ident 不在 idents 中，就切换到第一个。
   */
  next: () => void

  /**
   * 循环切换到上一个 ident。
   * 如果当前 ident 是 idents 中的第一个，就切换到最后一个。
   * 如果当前 ident 不在 idents 中，就切换到第一个。
   */
  prev: () => void

  /**
   * 随机切换到 idents 中的一个 ident。
   */
  random: () => void

  /**
   * 切换到第一个 ident。
   */
  toFirst: () => void

  /**
   * 切换到最后一个 ident。
   */
  toLast: () => void

  /**
   * 判断是否选中首项。
   * @returns 选中首项时为真
   */
  isFirst: () => boolean

  /**
   * 判断是否选中末项。
   * @returns 选中末项时为真
   */
  isLast: () => boolean

  /**
   * 跟踪是否选中首项。
   * @returns 选中首项时值为真的 State
   */
  matchFirst: () => State<boolean>

  /**
   * 跟踪是否选中末项。
   * @returns 选中末项时值为真的 State
   */
  matchLast: () => State<boolean>
}

type IdentValue<T extends Primitive = Primitive> = T
type PresentIdentValue<T extends PresentPrimitive = PresentPrimitive> = T

export type Ident<T extends IdentValue = IdentValue> = State<T>

export type CreateIdentOptions<T extends PresentIdentValue> = {
  /**
   * 可选的 ident 列表。
   *
   * 传入列表后，可以用 next 和 prev 循环切换。
   */
  idents?: [T, ...T[]]
}

/**
 * 创建可切换的标识。
 * @param initialIdent - 初始选项
 * @param options - 提供候选列表后，可以循环切换
 * @returns 当前选项的 State 和切换方法
 * @example
 * const [size, control] = createIdent('md', { idents: ['sm', 'md', 'lg'] })
 * control.next()
 * val(size) // 'lg'
 */
export function createIdent<T extends PresentIdentValue>(): [
  ident: State<T | undefined>,
  identifier: IdentOperator<T | undefined>,
]
export function createIdent<T extends PresentIdentValue>(
  initialIdent: T,
): [ident: State<T>, identifier: IdentOperator<T>]
export function createIdent<T extends PresentIdentValue>(
  initialIdent: T,
  options: {
    idents: [T, ...T[]]
  } & CreateIdentOptions<T>,
): [
  ident: State<T>,
  identifier: Omit<IdentOperator<T>, 'set'> &
    Omit<CycleIdentOperator<T>, keyof IdentOperator<T>>,
]
// 保存当前标识，传入列表后可以循环切换
export function createIdent(
  initialIdent?: PresentIdentValue,
  options?: CreateIdentOptions<PresentIdentValue>,
):
  | [
      ident: State<PresentIdentValue | undefined>,
      identifier: IdentOperator<PresentIdentValue | undefined>,
    ]
  | [
      ident: State<PresentIdentValue>,
      identifier: Omit<IdentOperator<PresentIdentValue>, 'set'> &
        Omit<
          CycleIdentOperator<PresentIdentValue>,
          keyof IdentOperator<PresentIdentValue>
        >,
    ] {
  const ident = createState<PresentIdentValue | undefined>(initialIdent)

  const set = (nextIdent: PresentIdentValue | undefined) => {
    ident.set(nextIdent)
  }

  const to = (nextIdent: PresentIdentValue | undefined) => {
    set(nextIdent)
  }

  const matcher = createMatcher(ident)

  const reset = () => {
    ident.set(initialIdent)
  }

  const identifier = {
    initialIdent,
    set,
    to,
    ...matcher,
    reset,
  } as IdentOperator<PresentIdentValue | undefined> & {
    /**
     * 切换当前标识。
     * @param ident - 要选中的标识
     */
    to: (ident: PresentIdentValue | undefined) => void
  }

  const idents = options?.idents

  if (!idents) {
    return [ident, identifier]
  }

  const getCurrentIndex = () => {
    return idents.indexOf(val(ident) as PresentIdentValue)
  }

  /**
   * 按下标切换，越界时循环取值。
   * @param index - 选项下标，负数从末尾数
   */
  const setByIndex = (index: number) => {
    const normalizedIndex =
      ((index % idents.length) + idents.length) % idents.length

    ident.set(idents[normalizedIndex])
  }

  /** 切到下一项，末尾回到第一项。 */
  const next = () => {
    const currentIndex = getCurrentIndex()
    const nextIndex = currentIndex === -1 ? 0 : currentIndex + 1

    setByIndex(nextIndex)
  }

  /** 切到上一项，开头回到最后一项。 */
  const prev = () => {
    const currentIndex = getCurrentIndex()
    const prevIndex = currentIndex === -1 ? 0 : currentIndex - 1

    setByIndex(prevIndex)
  }

  const random = () => {
    const randomIndex = Math.floor(Math.random() * idents.length)

    ident.set(idents[randomIndex])
  }

  const toFirst = () => {
    ident.set(idents[0])
  }

  const toLast = () => {
    ident.set(idents[idents.length - 1])
  }

  const isFirst = () => {
    return val(ident) === idents[0]
  }

  const isLast = () => {
    return val(ident) === idents[idents.length - 1]
  }

  const matchFirst = () => {
    return source(ident, value => value === idents[0])
  }

  const matchLast = () => {
    return source(ident, value => value === idents[idents.length - 1])
  }

  return [
    ident as State<PresentIdentValue>,
    {
      ...identifier,
      idents,
      next,
      prev,
      random,
      toFirst,
      toLast,
      isFirst,
      isLast,
      matchFirst,
      matchLast,
    } as Omit<IdentOperator<PresentIdentValue>, 'set'> &
      Omit<
        CycleIdentOperator<PresentIdentValue>,
        keyof IdentOperator<PresentIdentValue>
      >,
  ] as [
    State<PresentIdentValue>,
    Omit<IdentOperator<PresentIdentValue>, 'set'> &
      Omit<
        CycleIdentOperator<PresentIdentValue>,
        keyof IdentOperator<PresentIdentValue>
      >,
  ]
}
