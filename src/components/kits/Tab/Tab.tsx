/** 交付单个面板标签的名称、当前状态和激活行为。 */
import { source, val } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { Piv } from '../../Piv/Piv'
import { clickable } from '../../plugins/kits/clickable/clickable'
import { kit } from '../../tools/kit'
import { type TabProps } from './Tab.prop'
import './Tab.style'

export const Tab = kit<TabProps>(
  {
    name: 'Tab',
    componentDescription: '选择关联面板',
  },
  // 渲染可切换的标签入口
  (props, { name }) => (
    <Piv
      shadowProps={props}
      class={name}
      style={declareTokenStyles({
        tabSelected: source(props.selected, selected => selected ? 1 : 0),
        disabled: source(props.disabled, disabled => disabled ? 1 : 0),
      })}
      htmlProps={{
        'role': 'tab',
        'aria-controls': props.panelId,
        'aria-selected': val(props.selected) ? 'true' : 'false',
        'aria-disabled': val(props.disabled) ? 'true' : false,
        'tabIndex': val(props.disabled) ? -1 : undefined,
      }}
      on={{
        keydown: {
          passive: false,
          // Space 由 Clickable 在 keyup 激活；这里仅阻止浏览器滚动。
          callback: ({ element, event }) => {
            if (event.target === element && event.key === ' ') event.preventDefault()
          },
        },
      }}
      use={clickable({ onClick: () => {
        if (!val(props.disabled)) val(props.onSelect).call(props)
      } })}
    >
      {props.children}
    </Piv>
  ),
)
