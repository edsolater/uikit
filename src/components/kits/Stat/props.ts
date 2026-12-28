/** Stat 的内容与高度策略。 */
import type { JSX } from '@/foundation'
import {
  type KitController,
  type KitProps,
} from '../../tools/kit'

export const componentName = 'Stat'

export type StatProps = KitProps<{
  controller: StatController
  domTag: 'div'
  children?: JSX.Element
  props: {
    /** 按当前内容收放，空内容可收至零高。 */
    fitContent?: boolean
    /** 位置稳定的持久化键，用于复用相近宽度下的历史高度。 */
    heightKey?: string
    /** 内容已就绪并可记录自然高度。缺省时以非零自然高度判断。 */
    ready?: boolean
  }
}>

export interface StatController extends KitController<{ props: StatProps }> {}
