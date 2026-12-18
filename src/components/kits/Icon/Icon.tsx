/** 绘制随周围字号取档、继承文字颜色的辅助图形。 */
import { val } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import { type IconProps } from './Icon.prop'
import './Icon.style'

export const Icon = kit<IconProps>(
  { name: 'Icon', componentDescription: '显示辅助图形' },
  // 按图形定义绘制 SVG 图标
  (props, { name }) => (
    <Piv as="span" shadowProps={props} class={name}>
      <svg viewBox={val(props.shape)?.viewBox} fill="currentColor" aria-hidden="true">
        <path d={(val(props.filled) ? val(props.shape)?.filled : undefined) ?? val(props.shape)?.outline} />
      </svg>
    </Piv>
  ),
)
