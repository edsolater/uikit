/** 让普通 Token 在每个消费位置提供浏览器条件的匹配结果。 */
import type { Condition } from '../condition'
import { declare } from '../operations/declare'
import { token, type TokenOptions } from './core'

/**
 * 本地默认值为 0，匹配条件时为 1。直接引用、调用和 State 都共享该定义。
 * @param condition - 追加在消费位置的条件
 * @param name - Token 完整名称
 * @param cases - 同一来源的分支简写
 * @returns 由浏览器供值的普通 Token
 * @example
 * const over = conditionToken(isHovered, 'over')
 * over('blue', 'gray')
 */
export function conditionToken(condition: Condition, name: string, cases?: TokenOptions['cases']) {
  const source = token(0, {
    name,
    cases,
    address: '<scan-target-path>',
    // 在消费地址的默认值之后插入匹配声明。
    onScan: ({ input, role, node, conditionPath }, ast) => {
      // 派生定义继承回调，只有实际读取来源时才提供它的值。
      if (input !== source || role !== 'declaration-content') return
      // 等权条件（如 :where 和媒体查询）必须排在本地默认值之后。
      ast.insert(
        { after: node, conditionPath: { targetConditionPath: [...conditionPath.targetConditionPath, condition] } },
        declare(source, 1),
        { owner: node },
      )
    },
  })
  return source
}
