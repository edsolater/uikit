import { createState, type State, val } from '@/foundation'

/**
 * 整数计数器，支持增减、比较和重置。
 */
export interface CounterControl {
  /**
   * 初始计数值。
   *
   * 用于 reset，也用于外部读取默认计数。
   */
  initialCount: number

  /**
   * 设置当前计数。
   * @param count - 写入前去掉小数部分
   */
  set: (count: number) => void

  /**
   * 增加计数。
   *
   * 默认加 1，相加后去掉小数部分。
   * @param delta - 增加的量
   */
  increase: (delta?: number) => void

  /**
   * 减少计数。
   *
   * 默认减 1，相减后去掉小数部分。
   * @param delta - 减少的量
   */
  decrease: (delta?: number) => void

  /**
   * 判断当前计数是否等于目标值。
   * @param count - 目标计数，比较前先去掉小数部分
   * @returns 相等时为真
   */
  is: (count: number) => boolean

  /**
   * 判断当前计数是否不等于目标值。
   * @param count - 目标计数，比较前先去掉小数部分
   * @returns 不相等时为真
   */
  isNot: (count: number) => boolean

  /**
   * 恢复到 initialCount。
   */
  reset: () => void
}

/**
 * 去掉小数部分，负数也向零取整。
 * @param value - 待取整的数
 * @returns 截断后的值，如 -1.9 得到 -1
 */
function toInteger(value: number): number {
  return Math.trunc(value)
}

/**
 * 创建整数计数器。
 * @param initialCount - 起始计数，去掉小数部分
 * @returns 计数状态和调整计数的方法
 * @example
 * const [count, counter] = createCounter(0)
 * counter.increase()
 * val(count) // 1
 */
export function createCounter(
  initialCount = 0,
): [count: State<number>, counter: CounterControl] {
  const normalizedInitialCount = toInteger(initialCount)

  const count = createState(normalizedInitialCount)

  const set = (nextCount: number) => {
    count.set(toInteger(nextCount))
  }

  /**
   * 增加计数，结果向零取整。
   * @param delta - 增加量
   */
  const increase = (delta = 1) => {
    count.set((currentCount: number) => {
      return toInteger(currentCount + delta)
    })
  }

  /**
   * 减少计数，结果向零取整。
   * @param delta - 减少量
   */
  const decrease = (delta = 1) => {
    count.set((currentCount: number) => {
      return toInteger(currentCount - delta)
    })
  }

  const is = (targetCount: number) => {
    return val(count) === toInteger(targetCount)
  }

  const isNot = (targetCount: number) => {
    return val(count) !== toInteger(targetCount)
  }

  const reset = () => {
    count.set(normalizedInitialCount)
  }

  return [
    count,
    {
      initialCount: normalizedInitialCount,
      set,
      increase,
      decrease,
      is,
      isNot,
      reset,
    },
  ]
}
