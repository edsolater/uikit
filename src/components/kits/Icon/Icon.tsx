/** 绘制随周围字号取档、继承文字颜色的辅助图形。 */
import { state, val } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import { iconPropDefinition, type IconController, type IconProps } from './Icon.prop'
import './Icon.style'

export const Icon = kit<IconProps, IconController, typeof iconPropDefinition>(
  { name: 'Icon', componentDescription: '显示辅助图形', propDefinition: iconPropDefinition },
  (props, { name }) => {
    /** 当前绘制路径，填充版本缺省时沿用轮廓。 */
    const pathData = state(() =>
      (val(props.filled) ? val(props.shape.filled) : undefined) ?? val(props.shape.outline),
    )

    return (
      <Piv as="span" class={name}>
        {/* 内部 SVG 和 path 使用 Solid 原生 JSX 绑定，属性在此处从 State 读取实际值。 */}
        <svg viewBox={val(props.shape.viewBox)} fill="currentColor" aria-hidden="true">
          <path d={val(pathData)} />
        </svg>
      </Piv>
    )
  },
)
