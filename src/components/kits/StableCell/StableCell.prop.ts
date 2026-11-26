/**
 * StableCell 的内容和尺寸身份协议。
 *
 * 让独立容器或二维布局共享同一套尺寸事实。
 *
 * 消费者只提交身份和约束，不接管测量或持久化。
 */
import { kitPropDefinition, type KitProps, type KitController } from '../../tools/kit'
import type { Source } from '@/foundation'
import type { StableCellIdentity, StableCellMemory, StableCellScope } from './stableCellMemory'
import type { StableCellStyleConfig } from './StableCell.style'

/** 组件统一身份。 */
export const componentName = 'StableCell'

/** 内容的稳定身份及可选共享尺寸控制器。 */
export type StableCellProps = KitProps<{
  controller: StableCellController
  $styleConfig: StableCellStyleConfig
}> & {
  /** 跨挂载稳定的记录身份。 */
  identity: StableCellIdentity
  /** 记录所处布局条件。 */
  scope: Source<StableCellScope>
  /** 同一布局共享尺寸事实，省略时由组件独立创建。 */
  memory?: StableCellMemory
  /** 内容是否已就绪可测量；加载占位期间保留历史尺寸，缺省为 true。 */
  ready?: Source<boolean | undefined>
}

/** 组件字段的消费协议。 */
export const stableCellPropDefinition = {
  ...kitPropDefinition,
  identity: 'tracked-value',
  scope: 'source',
  memory: 'tracked-value',
  ready: 'source',
} as const

/** 实例输入控制。 */
export interface StableCellController extends KitController<{
  props: StableCellProps
  propDefinition: typeof stableCellPropDefinition
}> {}
