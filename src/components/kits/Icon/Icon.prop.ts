/** 图标图形、填充选择和内建组件字段。 */
import type { Source } from '@/foundation'
import { type KitController, type KitProps } from '../../tools/kit'

/** 图形的原始坐标系、轮廓路径和可选的填充路径。 */
export type IconShape = {
  viewBox: string
  outline: string
  filled?: string
}

export type IconProps = Pick<
  KitProps<{ props: IconProps; controller: IconController }>,
  'descriptionDisplay' | 'ref' | 'shadowProps' | 'use'
> & {
  shape: Source<IconShape>
  filled?: Source<boolean | undefined>
}

export type IconController = KitController<{ props: IconProps }>
