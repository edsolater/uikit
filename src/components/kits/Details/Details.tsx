/**
 * 按需展开的内容承载机制。
 *
 * 保留原生摘要、开关和键盘行为。
 *
 * 调用方决定正文的信息意义及其布局。
 */
import { createDomRef } from '@/capabilities/createDomRef'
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
  (props, { name, addController }) => {
    const open = withDefault(props.open, true)
    const [details, receive] = createDomRef<HTMLDetailsElement>()
    // 展开状态由原生详情区持有，命令与摘要交互共用 toggle 通知。
    addController({
      open() { details.open = true },
      close() { details.open = false },
    })
    return (
      <Piv
        shadowProps={props}
        class={name}
        as="details"
        domRef={receive}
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
