/** 绘制随周围字号取档、继承文字颜色的辅助图形。 */
import { val } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import { iconPropDefinition, type IconController, type IconProps } from './Icon.prop'
import './Icon.style'

export const Icon = kit<IconProps, IconController, typeof iconPropDefinition>(
  { name: 'Icon', componentDescription: '显示辅助图形', propDefinition: iconPropDefinition },
  (props, { name }) => {
    const path = () => {
      const shape = val(props.shape)
      return (val(props.filled) ? shape.filled : undefined) ?? shape.outline
    }

    return (
      <Piv as="span" class={name}>
        <svg viewBox={val(props.shape).viewBox} fill="currentColor" aria-hidden="true">
          <path d={path()} />
        </svg>
      </Piv>
    )
  },
)
