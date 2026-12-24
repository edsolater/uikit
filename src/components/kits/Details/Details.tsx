/**
 * 按需展开的内容承载机制。
 *
 * 保留原生摘要、开关和键盘行为。
 *
 * 调用方决定正文的信息意义及其布局。
 */
import { val, withDefault } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import {
  componentName,
  type DetailsProps,
} from './Details.prop'
import './Details.style'

/**
 * 保留原生键盘与展开语义的按需阅读区域。
 */
export const Details = kit<DetailsProps>(
  {
    name: componentName,
    componentDescription: '按需展开内容',
  },
  // 按展开状态显示详情
  (props, { name }) => {
    const open = withDefault(props.open, true)
    return (
      <Piv
        shadowProps={props}
        class={name}
        as="details"
        htmlProps={{ open }}
        on={{
          toggle: ({ element }) => {
            val(props.onToggle)?.((element as HTMLDetailsElement).open)
          },
        }}
      >
        <Piv as="summary">{props.summary}</Piv>
        {props.children}
      </Piv>
    )
  },
)
