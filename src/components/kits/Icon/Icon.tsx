/** 将调用方提供的图形作为随文字字号和颜色变化的辅助标识。 */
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
        <svg viewBox={val(props.shape).viewBox} width="1em" height="1em" fill="currentColor" aria-hidden="true">
          <path d={path()} />
        </svg>
      </Piv>
    )
  },
)
