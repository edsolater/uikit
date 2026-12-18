/**
 * Numeric 将原值格式化为固定有效位数的行内文字。
 */
import { src } from '@/foundation'
import { isFinite } from '@edsolater/fnkit'
import { tabularNum } from '../../plugins/kits/tabular-num/tabular-num'
import { kit } from '../../tools/kit'
import { Text } from '../Text/Text'

import {
  componentName,
  type NumericProps,
} from './Numeric.prop'

/**
 * 固定显示指定有效位数（默认3）；缺值与非有限数显示斜杠，输入变化持续更新。
 */
export const Numeric = kit<NumericProps>(
  { name: componentName },
  // 按精度设置显示数值
  (props, { name }) => {
    const formatted = srcFormatNumber(props.value, props.significantDigits, props.percent)
    return <Text inline shadowProps={props} class={name} use={tabularNum()}>{formatted}</Text>
  },
)

/** 按同一套有效位数规则格式化数字和百分比。 */
const srcFormatNumber = src(
// 格式化有效数字，按需转成百分比
(value: number | null | undefined, digits: number = 3, percent?: boolean) => {
  if (!isFinite(value)) return '/'
  return new Intl.NumberFormat('zh-CN', {
    style: percent ? 'percent' : 'decimal',
    minimumSignificantDigits: digits,
    maximumSignificantDigits: digits,
  }).format(value)
})
