/**
 * Percent 是分子与分母的百分比展示组件。
 *
 * 计算比值并组合 Numeric 显示数字和百分号，无有效比值时显示斜杠。
 *
 * 将比值语义与数字格式分别交给负责的组件。
 */
import { check, makeSourceable, Show } from '@/foundation'
import { isFinite, notUndefined } from '@edsolater/fnkit'
import { Numeric } from '../Numeric/Numeric'
import { Text } from '../Text/Text'
import { Piv } from '../../Piv/Piv'

import { kit, type KitComponent } from '../../tools/kit'

import {
  componentName,
  percentPropDefinition,
  type PercentProps,
  type PercentController,
} from './Percent.prop'

/**
 * 将分子与分母的比值呈现为百分数；缺值、非有限数或零分母整项显示斜杠。
 */
export const Percent: KitComponent<{
  props: PercentProps
  controller: PercentController
}> = kit(
  { name: componentName, propDefinition: percentPropDefinition },
  (props, { name }) => {
    const percentage = calculatePercentage(props.numerator, props.denominator)
    const hasPercentage = check(percentage, notUndefined)
    return (
      <Piv as="span" shadowProps={props} class={name}>
        <Show when={hasPercentage} fallback={<Text>/</Text>}>
          <Numeric
            value={percentage}
            significantDigits={props.significantDigits}
          />
          <Text>%</Text>
        </Show>
      </Piv>
    )
  },
)

/** 同步返回普通百分数或缺值；要求有限分子与非零有限分母。 */
function rawCalculatePercentage(
  numerator: number | null | undefined,
  denominator: number | null | undefined,
) {
  return isFinite(numerator) && isFinite(denominator) && denominator !== 0
    ? (numerator / denominator) * 100
    : undefined
}

/** 接受分子与分母 Source，返回持续跟随两者的百分数 Source。 */
const calculatePercentage = makeSourceable(rawCalculatePercentage)
