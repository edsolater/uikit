/**
 * Label 是独立控件的可见字段标题。
 *
 * 通过 for 关联控件，并在需要时提供辅助说明入口。
 *
 * 让标题、控件和说明各自保持职责，通过字段身份协作。
 */
import { makeSourceable, Show, withDefault } from '@/foundation'
import { Help } from '../Help/Help'
import { Piv } from '../../Piv/Piv'

import { hasTooltipContent } from '../../plugins/kits/tooltip/tooltip'

import { kit, type KitComponent } from '../../tools/kit'

import {
  componentName,
  labelPropDefinition,
  type LabelProps,
  type LabelController,
} from './Label.prop'
import './Label.style'
import { useFormFieldId } from '../FormField/FormField'

/**
 * 显示标题与说明，保持原生表单关联，浮层不参与字段布局。
 */
export const Label: KitComponent<{
  props: LabelProps
  controller: LabelController
}> = kit(
  { name: componentName, propDefinition: labelPropDefinition },
  (props, { name }) => {
    const fieldId = useFormFieldId()
    const targetId = withDefault(props.for, fieldId ?? undefined)
    const hasTooltip = hasTooltipContent(props.tooltip)
    const helpLabel = describeHelp(props.children)
    return (
      <Piv as="span" shadowProps={props} class={name}>
        <Piv
          as="label"
          htmlProps={{ for: targetId }}
        >
          {props.children}
        </Piv>
        <Show when={hasTooltip}>
          <Help
            tooltip={props.tooltip}
            trigger={props.tooltipTrigger}
            label={helpLabel}
          />
        </Show>
      </Piv>
    )
  },
)

/** 同步生成帮助入口的普通名称。 */
function rawDescribeHelp(title: string) {
  return title + '说明'
}

/** 保持标题来源，帮助入口在消费时取得最新名称。 */
const describeHelp = makeSourceable(rawDescribeHelp)
