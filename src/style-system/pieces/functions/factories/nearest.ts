/**
 * CSS 吸附函数工厂。
 *
 * 根据候选值与单位生成吸附公式。
 *
 * 长度、角度和时间可以共用同一套算法。
 */
import { cssFunction } from '../../../css-function'
import type { JSSValue, JSSValuable } from '../../../content'

/** 吸附函数的名称和候选值。 */
export interface NearestOptions {
  /** CSS 函数名，省略开头的两个短横线。 */
  name: string
  /** 候选值的数值部分，至少提供一个。 */
  curve: readonly number[]
  /** 候选值共用的 CSS 单位，如 `px` 或 `deg`。 */
  unit: string
}

/**
 * 创建一个 CSS 函数，把输入值吸附到最近的候选值。距离相同时取较大值。
 *
 * @param arg1 - 指定 CSS 函数名，以及候选值的数值和共同单位。
 * @returns 吸附函数。传入与候选值可比较的 CSS 值，得到表示吸附结果的表达式。
 * @example
 * const nearest = createNearest({ name: 'nearest', curve: [2, 4, 8], unit: 'px' })
 * nearest('5px') // 浏览器选中 4px
 * nearest('6px') // 恰好在 4px 和 8px 的中点，选中 8px
 */
export function createNearest({ name, curve, unit }: NearestOptions): (value: JSSValuable) => JSSValue {
  /** 候选值按升序排列，重复值只保留一次。 */
  const points = [...new Set(curve)].sort((a, b) => a - b)
  return cssFunction(`
    @function --${name}(--value) {
      result: ${nearestExpression(points, unit)};
    }
  `)
}

/**
 * 生成 CSS 表达式，让浏览器把输入值吸附到最近的候选值。
 * @param points - 按升序排列且不重复的候选数值。
 * @param unit - 候选值共用的 CSS 单位。
 * @returns 由浏览器对 `--value` 求值的 `calc()` 表达式。
 * @example
 * nearestExpression([2, 4, 8], 'px') // --value 为 7px 时吸附到 8px
 */
function nearestExpression(points: number[], unit: string): string {
  /** 吸附结果由最小候选值和各段的增量相加得到。 */
  const terms = [`${points[0]}${unit}`]
  for (const { lower, upper, interval } of equalIntervals(points)) {
    // 每达到一对相邻候选值的中点，就增加一个步长，最多加上整段的长度。
    terms.push(`clamp(
      0${unit},
      round(var(--value) - ${lower}${unit}, ${interval}${unit}),
      ${upper - lower}${unit}
    )`)
  }
  return `calc(${terms.join(' + ')})`
}

/**
 * 将步长相同的相邻区间合成一段，每段只需取整一次。
 * @param points - 从小到大排列且不重复的候选数值。
 * @returns 依次给出每段的起点、终点和步长。
 * @example
 * Array.from(equalIntervals([1, 2, 3, 5, 7]))
 * // 第一段从 1 到 3，每次增加 1。第二段从 3 到 7，每次增加 2。
 */
function* equalIntervals(points: number[]) {
  let first = 0
  while (first < points.length - 1) {
    const interval = points[first + 1] - points[first]
    let last = first + 1
    while (last + 1 < points.length && points[last + 1] - points[last] === interval) last++
    yield { lower: points[first], upper: points[last], interval }
    first = last
  }
}
