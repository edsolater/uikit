/**
 * Input 有效性判断的输入与结果。
 *
 * invalid 标记输入无效，validIf 提供校验条件。
 *
 * 输入框根据这两项计算 isValid。
 */
import type { MayArray } from '@edsolater/fnkit'
import type { Source, State } from '@/foundation'
import type { StatusProps } from '../utils/parseStatusProps'

/** 一项可持续更新的有效性条件，should 为 true 时通过。 */
export type InputValidationRule = {
  should: Source<boolean>
}

/** 单条校验条件。数组里的 undefined 算未通过。 */
export type InputValidationInput = Source<
  boolean | InputValidationRule | undefined
>

/** 需要全部通过的校验条件，单项与条件数组均可保留来源。 */
export type InputValidationConditions = MayArray<Source<boolean | InputValidationRule> | undefined>

/** 外部无效标记与校验条件共同决定最终有效性。 */
export type InputValidityProps = StatusProps<'invalid'> & {
  /** 省略时不额外校验。提供多条条件时，每条都要通过。 */
  validIf?: InputValidationConditions
}

/** 保留响应来源的最终有效性，不接管字段值。 */
export type InputValidity = {
  isValid: State<boolean>
}
