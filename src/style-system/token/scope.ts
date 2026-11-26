/**
 * 当前同步样式解释的实例写入作用域。
 *
 * 收集 Token 实例覆盖，将样式材料交给材料作用域后输出 CSS 标量。
 *
 * 共享定义不保存实例值，嵌套执行和退出后恢复此前作用域。
 */
import type { Token } from './core'
import { cssTokenName } from './css'
import { isJSSContent, type JSSContent } from '../content'
import type { StyleValueScope } from './style-value-scope'

/** 交给 DOM 的实例覆盖是 CSS 字符串、数字或清除值。 */
export type TokenStyleValue = string | number | undefined

/** 当前同步解释所收集的目标与覆盖。 */
let currentValues: Map<Token, TokenStyleValue | JSSContent> | undefined

/**
 * 在当前同步样式解释中写入 Token，不改变共享 default 或状态规则。
 * 调用方必须处于 collectTokenStyles 建立的实例作用域。
 */
export function writeTokenValue(target: Token, value: TokenStyleValue | JSSContent): void {
  currentValues!.set(target, value)
}

/**
 * 同步执行本次实例样式解释并返回覆盖；未写入的目标自然恢复样式默认。
 * 解释退出后恢复上层作用域，异常与嵌套执行均不遗留当前实例。
 * 首次遇到材料时按需创建作用域；退回纯标量时只清理已有作用域。
 */
export function collectTokenStyles(
  interpret: () => void,
  getOrCreateMaterialScope?: () => StyleValueScope,
  existingMaterialScope?: StyleValueScope,
): Record<string, TokenStyleValue> {
  /** 嵌套解释结束后恢复上层收集。 */
  const parentValues = currentValues
  /** 本次解释产生的覆盖。 */
  const values = new Map<Token, TokenStyleValue | JSSContent>()
  currentValues = values
  try {
    interpret()
    /** 不含材料时直接交给实例样式的标量。 */
    const scalar: Record<string, TokenStyleValue> = {}
    for (const [target, value] of values) {
      if (isJSSContent(value)) {
        if (!getOrCreateMaterialScope) throw new Error('实例样式材料需要材料作用域。')
        return getOrCreateMaterialScope().resolve(values)
      }
      scalar[cssTokenName(target)] = value
    }
    existingMaterialScope?.clear()
    return scalar
  } finally {
    currentValues = parentValues
  }
}
