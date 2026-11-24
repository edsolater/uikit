/**
 * Numeric 是统一有效位数的数值展示组件。
 *
 * 将原值格式化为中文环境的数字文本，缺值或非有限数显示斜杠。
 *
 * 让数值表达保持一致，同时保留上游数据。
 */
import { Text } from '../Text/Text'
import { makeSourceable } from '@/foundation'
import { isFinite } from '@edsolater/fnkit'
import { kit, type KitComponent } from '../../tools/kit'

import { tabularNum } from '../../plugins/kits/tabular-num/tabular-num'
import {
  componentName,
  numericPropDefinition,
  type NumericProps,
  type NumericController,
} from './Numeric.prop'

/**
 * 固定显示指定有效位数（默认3）；缺值与非有限数显示斜杠，输入变化持续更新。
 */
export const Numeric: KitComponent<{
  props: NumericProps
  controller: NumericController
}> = kit(
  { name: componentName, propDefinition: numericPropDefinition },
  (props, { name }) => {
    const formatted = formatNumber(props.value, props.significantDigits)
    return (
      <Text shadowProps={props} class={name} is={tabularNum()}>
        {formatted}
      </Text>
    )
  },
)

/** 同步格式化普通数字，未指定有效位数时使用三位。 */
function rawFormatNumber(value: number | null | undefined, digits = 3) {
  if (!isFinite(value)) return '/'
  return new Intl.NumberFormat('zh-CN', {
    minimumSignificantDigits: digits,
    maximumSignificantDigits: digits,
  }).format(value)
}

/** 原值和有效位数均保持来源，格式化结果由 Text 消费。 */
const formatNumber = makeSourceable(rawFormatNumber)
