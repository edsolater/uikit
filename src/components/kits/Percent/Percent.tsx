/**
 * Percent 是分子与分母的百分比展示组件。
 *
 * 计算比值并组合 Numeric 显示数字和百分号，无有效比值时显示斜杠。
 *
 * 将比值语义与数字格式分别交给负责的组件。
 */
import { check, src, Show } from '@/foundation'
import { isFinite } from '@edsolater/fnkit'
import { Numeric } from '../Numeric/Numeric'
import { Text } from '../Text/Text'
import { Piv } from '../../Piv/Piv'

import { kit } from '../../tools/kit'

import {
  componentName,
  percentPropDefinition,
  type PercentProps,
  type PercentController,
} from './Percent.prop'

/**
 * 将分子与分母的比值呈现为百分数；缺值、非有限数或零分母整项显示斜杠。
 */
export const Percent = kit<PercentProps, PercentController, typeof percentPropDefinition>(
  { name: componentName, propDefinition: percentPropDefinition },
  (props, { name }) => {
    const percentage = srcCalculatePercentage(props.numerator, props.denominator)
    /** 有有效比值时显示百分数；缺值整项显示斜杠。 */
    const hasPercentage = check(percentage, value => value !== undefined)
    return (
      <Piv as="span" shadowProps={props} class={name}>
        <Show when={hasPercentage} fallback={<Text inline>/</Text>}>
          <Numeric
            value={percentage}
            significantDigits={props.significantDigits}
          />
          <Text inline>%</Text>
        </Show>
      </Piv>
    )
  },
)

/** 跟随分子与分母计算百分数，要求有限分子与非零有限分母。 */
const srcCalculatePercentage = src((
  numerator: number | null | undefined,
  denominator: number | null | undefined,
) => {
  return isFinite(numerator) && isFinite(denominator) && denominator !== 0
    ? (numerator / denominator) * 100
    : undefined
})
