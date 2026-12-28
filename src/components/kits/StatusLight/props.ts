/** 状态灯的值、颜色映射与实例控制契约。 */
import { type KitController, type KitProps } from '../../tools/kit'

export const componentName = 'StatusLight'

/** 颜色字符串绘制灯芯。对象可以为同一颜色添加柔和光晕。 */
export type StatusLightAppearance = string | { color: string; glow?: boolean }

export type StatusLightProps = KitProps<{
  controller: StatusLightController
  domTag: 'span'
  props: {
    /** 必填。决定指示灯外观的状态。 */
    status: string | boolean
    statusColor?: Readonly<Record<string, StatusLightAppearance>>
  }
}>

export type StatusLightController = KitController<{ props: StatusLightProps }>
