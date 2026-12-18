/** 单一源 Rules 账本与登记句柄，不负责编译或 DOM 提交。 */
import { assert } from '@edsolater/fnkit'
import type { Rule, RuleHandle, Rules } from './rule'

export const registeredRules: Rules = []

/**
 * 按顺序登记；句柄只控制自己的声明，覆盖交给 CSS。
 * @param entry - 要登记的声明及条件地址
 * @returns 只管理本条规则的句柄
 * @example
 * const handle = registerRule(entry)
 * handle.remove() // 撤销这条规则
 */
export function registerRule(entry: Rule): RuleHandle {
  registeredRules.push(entry)
  return {
    // 删除本次登记
    remove: () => {
      const index = registeredRules.indexOf(entry)
      if (index !== -1) registeredRules.splice(index, 1)
    },
    // 更新本次登记；删除后报错
    replace: value => {
      assert(registeredRules.includes(entry), '当前句柄已删除。')
      entry[2] = value
    },
  }
}
