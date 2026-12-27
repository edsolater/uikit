/** Token 调用把精确值或范围解释成普通样式表达式。 */
import { isObject } from '@edsolater/fnkit'
import { createJSSContent, isJSSContent, type JSSValuable, type JSSValue } from '../content'
import { tokenByName } from './names'
import type { Token } from './core'
import { cssTokenName } from './css'

export type TokenChoice = JSSValuable | Record<string, JSSValuable>
export type ValueStateRule = JSSValuable | ((base: JSSValuable) => JSSValuable)
export type ValueStateInput = Record<string, ValueStateRule | Record<string, ValueStateRule>>

/** 样式材料本身也可能是对象，只有普通映射才按枚举展开。 */
export function isChoiceMap<T extends ValueStateRule>(
  value: T | Record<string, T>,
): value is Record<string, T> {
  return isObject(value) && !isJSSContent(value)
}

/**
 * 布尔简写只匹配 1。条件使用变量名，依赖保留原 Token 以便发布定义。
 * @param source - 在当前位置选择分支的变量
 * @param choice - 成立时的值或枚举映射
 * @param fallback - 没有分支命中时的值，缺省时省去 else
 * @returns 由浏览器在声明位置求值的 CSS 条件
 */
export function selectToken(source: Token, choice: TokenChoice, fallback?: JSSValuable): JSSValue {
  const entries = Object.entries(isChoiceMap(choice) ? choice : { 1: choice })
  return createJSSContent(resolve => {
    const branches: string[] = []
    for (const [key, value] of entries) {
      const output = resolve(value)
      if (output === undefined) continue
      const condition = /^[<>]/.test(key) ? ` ${key.replace(/^([<>]=?)\s*/, '$1 ')}` : `: ${key}`
      branches.push(`style(${cssTokenName(source)}${condition}): ${output}`)
    }
    const otherwise = resolve(fallback)
    if (!branches.length) return otherwise
    if (otherwise !== undefined) branches.push(`else: ${otherwise}`)
    return `if(${branches.join('; ')})`
  }, [source, ...entries.map(([, value]) => value), fallback])
}

/**
 * 回调都读取同一基础值。后写的条件包在外层，优先于前面的条件。
 * @param base - 未命中时使用的基础值
 * @param state - 以 Token 完整名称或分支名为键的变化
 * @returns 可嵌套、可延迟输出的普通样式值
 */
export function atom(base: JSSValuable, state?: ValueStateInput): JSSValue {
  const apply = (rule: ValueStateRule): JSSValuable =>
    typeof rule === 'function' && !isJSSContent(rule) ? rule(base) : rule
  let result = base
  for (const [name, rule] of Object.entries(state ?? {})) {
    if (rule === undefined) continue
    const source = tokenByName(name)
    if (!source) {
      // 选择器和 @ 规则属于规则地址，只有名称才可能因模块顺序而缺失。
      if (!name.includes('&') && !name.startsWith('@'))
        console.warn(`未登记样式状态 ${name}，已跳过。请先载入对应的 Token 定义。`)
      continue
    }
    const choice = isChoiceMap<ValueStateRule>(rule)
      ? Object.fromEntries(Object.entries(rule).map(([key, value]) => [key, apply(value)]))
      : apply(rule)
    result = source(choice, result)
  }
  return isJSSContent(result) ? result : createJSSContent(resolve => resolve(result), [result])
}
