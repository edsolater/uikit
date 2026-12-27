/**
 * 简短补充说明的帮助入口。
 *
 * 拥有默认问号及其可访问名称，通过既有 tooltip 插件显示内容。
 *
 * 让字段标题和其他界面都能组合相同的帮助组件。
 */
import { Piv } from '../../Piv/Piv'
import { withDefault } from '@/foundation'

import { configPlugin } from '../../plugins/tools/configPlugin'
import { tooltip } from '../../plugins/kits/tooltip/tooltip'
import { kit } from '../../tools/kit'
import {
  componentName,
  type HelpProps,
} from './Help.prop'
import './Help.style'

/**
 * 显示可独立使用的帮助入口，浮层定位与阅读交互交给 tooltip。
 */
export const Help = kit<HelpProps>(
  {
    name: componentName,
    componentDescription: '查看补充说明',
  },
  // 将帮助内容绑定到触发入口
  (props, { name, addController }) => {
    const label = withDefault(props.label, '帮助说明')
    const trigger = withDefault(props.trigger, '?')
    const { plugin: tooltip_, controller } = configPlugin(tooltip, { content: props.tooltip })
    addController({ show: controller.showPopover, hide: controller.hidePopover })
    return (
      <Piv
        shadowProps={props}
        as="button"
        class={name}
        use={tooltip_}
        label={label}
        htmlProps={{ type: 'button' }}
      >
        {trigger}
      </Piv>
    )
  },
)
