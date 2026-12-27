/**
 * 当前同步样式解释的实例写入作用域。
 *
 * 收集 Token 实例覆盖，将样式材料交给材料作用域后输出 CSS 标量。
 *
 * 共享定义不保存实例值，嵌套执行和退出后恢复此前作用域。
 */
import type { Source } from '@/foundation'
import type { Token } from './core'
import { cssTokenName } from './css'
import { isJSSContent, type JSSValue } from '../content'
import type { StyleValueScope } from './style-value-scope'

/** 交给 DOM 的实例覆盖是 CSS 字符串、数字或清除值。 */
export type TokenStyleValue = string | number | undefined

/** 当前同步解释所收集的目标与覆盖。 */
let currentValues: Map<Token, TokenStyleValue | JSSValue> | undefined

/**
 * 在 collectTokenStyles 的同步回调里覆盖当前实例的样式，不改共享默认值。
 * @param target - 要覆盖的 Token
 * @param value - 当前实例的值，传 undefined 撤销覆盖
 */
export function writeTokenValue(target: Token, value: TokenStyleValue | JSSValue): void {
  currentValues!.set(target, value)
}

/**
 * 将完整 Token 名称映射为 CSS 变量名，保留每个字段的来源。
 * @param values - 以注册的完整名称为键的声明，undefined 清除该项
 * @returns 可交给节点 style 的变量覆盖
 * @example
 * declareTokenStyles({ loading: 0, size: 'small' })
 */
export function declareTokenStyles(values: Record<string, Source<TokenStyleValue>>) {
  return Object.fromEntries(
    Object.entries(values).map(([name, value]) => [cssTokenName(name), value]),
  )
}

/**
 * 同步执行样式规则，只返回这次为当前实例写入的覆盖值。
 * 解释退出后恢复上层作用域，异常与嵌套执行均不遗留当前实例。
 * 首次遇到材料时按需创建作用域；退回纯标量时只清理已有作用域。
 * @param interpret - 同步执行组件样式规则
 * @param getOrCreateMaterialScope - 编译材料时必传，省略会抛错
 * @param existingMaterialScope - 只剩标量时需要清理的旧作用域
 * @returns 当前实例的样式覆盖
 * @example
 * collectTokenStyles(interpret, getOrCreateMaterialScope, existingMaterialScope) // 只保留本次实际写入的覆盖
 */
export function collectTokenStyles(
  interpret: () => void,
  getOrCreateMaterialScope?: () => StyleValueScope,
  existingMaterialScope?: StyleValueScope,
): Record<string, TokenStyleValue> {
  /** 嵌套解释结束后恢复上层收集。 */
  const parentValues = currentValues
  /** 本次解释产生的覆盖。 */
  const values = new Map<Token, TokenStyleValue | JSSValue>()
  currentValues = values
  try {
    interpret()
    /** 不含材料时直接交给实例样式的标量。 */
    const scalar: Record<string, TokenStyleValue> = {}
    for (const [target, value] of values) {
      if (!isJSSContent(value)) {
        scalar[cssTokenName(target)] = value
        continue
      }
      if (!getOrCreateMaterialScope) throw new Error('实例样式材料需要材料作用域。')
      return getOrCreateMaterialScope().resolve(values)
    }
    existingMaterialScope?.clear()
    return scalar
  } finally {
    currentValues = parentValues
  }
}
