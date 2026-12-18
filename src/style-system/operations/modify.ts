/**
 * 自定义属性的条件修改入口。
 *
 * 验证双方材料、选择领域应用，构造供编译消费的修改内容。
 *
 * 操作入口保存颜色与表达变化规则，实例、步骤和撤销由编译实现负责。
 */
import { compileCSSModification } from '../token/modify'
import { cssCustomProperty, cssOperation } from '../token/css'
import {
  assert,
  hasProperty,
  isFunction,
  isString,
  matchShape,
} from '@edsolater/fnkit'
import { type Expression } from '../content'
import type { Declaration } from './declare'
import {
  colorModificationShape,
  type ColorModificationContent,
} from '../modification'
import { oklch } from '../pieces/functions/oklch'
import { isToken, type Token, type TokenInput } from '../token/core'

/** 修改方交付的领域材料；各 type 的参数由其实际应用定义。 */
export type ModifyProtocol = Parameters<
  (typeof modifyTypes)[keyof typeof modifyTypes]['apply']
>[1]

/**
 * 为 Token 创建一条条件修改声明。根据 type 选择配方，
 * 编译时用它调整上一步的表达式。
 * 修改以根据地的有效声明为基础；颜色材料保留配方 CSS 引用，
 * 生效条件由 CSS 决定。
 * 相同 id 在同一定义内共用一步；未指定 id 时每次调用形成独立步骤。
 * @example
 * const surfaceColor = token(baseColor, {
 *   name: 'button-surface',
 *   address: '.Button',
 * })
 * rules('.Button', [[key('background-color'), surfaceColor]])
 * rules(['.Button', '&:hover'], [modify(surfaceColor, hoverChange)])
 * @param target - 被修改的 Token
 * @param modification - 修改配方
 * @param options - 可选的步骤标识
 * @returns 应用配方的声明
 */
export function modify(
  target: Token,
  modification: ModifyProtocol,
  options?: { id?: string | symbol },
): Declaration {
  assert(isToken(target), 'modify 需要 Token 目标。')
  const strategy =
    hasProperty(modification, 'type', isString) &&
    Object.hasOwn(modifyTypes, modification.type)
      ? modifyTypes[modification.type]
      : undefined
  assert(
    strategy && strategy.accepts(modification),
    'modify 需要颜色配方或表达变化材料。',
  )
  const content = Object.assign(
    cssOperation(
    // 编译自定义属性的修改步骤
    (context, controller) => {
      // 按策略从当前表达式算出替换值
      compileCSSModification(
        context,
        controller,
        cssCustomProperty(target),
        current =>
          (
            strategy.apply as (
              current: Expression,
              change: ModifyProtocol,
            ) => TokenInput
          )(current, modification),
        options?.id,
      )
    }),
    { kind: 'css-modification' },
  )
  return [target, content]
}

/** 任意 CSS 表达变化的描述；回调由 Modify 使用端应用，不承诺可独立声明。 */
export interface ExpressionModification {
  type: 'expression'
  /**
   * 计算新的表达式内容。
   * @param currentExpression - 当前表达式
   * @returns 替换当前表达式的内容
   */
  detail: (currentExpression: Expression) => TokenInput
}

/** 各领域的材料检查及前序表达式应用；不介入通用步骤、归属和撤销。 */
const modifyTypes = {
  color: {
    /**
     * 判断能否用这个 Token 调整颜色。
     * @param change - 候选修改项
     * @returns Token 符合颜色调整规则时为 true
     */
    accepts: (change: unknown) =>
      isToken(change) && matchShape(change, colorModificationShape),
    /**
     * 用颜色配方调整上一步的颜色。
     * @param current - 上一步得到的颜色表达式
     * @param change - 描述通道变化的颜色配方
     * @returns 调整后的 OKLCH 表达式
     */
    apply: (current: Expression, change: ColorModificationContent) =>
      oklch(current, change),
  },
  expression: {
    /**
     * 判断修改项能否直接处理表达式。
     * @param change - 候选修改项
     * @returns 带有可调用的 detail 时为 true
     */
    accepts: (change: unknown): boolean =>
      hasProperty(change, 'detail', isFunction),
    /**
     * 把上一步的表达式交给回调修改。
     * @param current - 上一步的表达式
     * @param change - 提供 detail 回调的修改项
     * @returns 回调返回的内容
     */
    apply: (current: Expression, change: ExpressionModification) =>
      change.detail(current),
  },
}
