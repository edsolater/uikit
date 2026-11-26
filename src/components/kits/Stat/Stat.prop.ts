/** Stat 的内容与高度策略。 */
import type { JSX, Source } from '@/foundation'
import {
  kitPropDefinition,
  type KitController,
  type KitProps,
} from '../../tools/kit'

export const componentName = 'Stat'

export type StatProps = Omit<KitProps<{
  controller: StatController
  domTag: 'div'
}>, 'children'> & {
  children?: JSX.Element
  /** 按当前内容收放，空内容可收至零高。 */
  fitContent?: Source<boolean | undefined>
  /** 位置稳定的持久化键，用于复用相近宽度下的历史高度。 */
  heightKey?: Source<string | undefined>
  /** 内容已就绪并可记录自然高度。缺省时以非零自然高度判断。 */
  ready?: Source<boolean | undefined>
}

export const statPropDefinition = {
  ...kitPropDefinition,
  fitContent: 'source',
  heightKey: 'source',
  ready: 'source',
  children: 'tracked-value',
} as const

export interface StatController extends KitController<{
  props: StatProps
  propDefinition: typeof statPropDefinition
}> {}
