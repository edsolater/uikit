/** 图标图形、填充选择和内建组件字段。 */
import { type KitController, type KitProps } from '../../tools/kit'

/** 图形的原始坐标系、轮廓路径和可选的填充路径。 */
export type IconShape = {
  viewBox: string
  outline: string
  filled?: string
}

export type IconProps = KitProps<{
  controller: IconController
  domTag: 'span'
  props: {
    /** 必填。图形的坐标系与轮廓。 */
    shape: IconShape
    filled?: boolean
  }
}>

export type IconController = KitController<{ props: IconProps }>
