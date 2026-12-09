/** 交付单个面板标签的名称、当前状态和激活行为。 */
import { val } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { clickable } from '../../plugins/kits/clickable/clickable'
import { kit } from '../../tools/kit'
import { tabPropDefinition, type TabController, type TabProps } from './Tab.prop'
import './Tab.style'

export const Tab = kit<TabProps, TabController, typeof tabPropDefinition>(
  {
    name: 'Tab',
    componentDescription: '选择关联面板',
    propDefinition: tabPropDefinition,
  },
  (props, { name }) => (
    <Piv
      shadowProps={props}
      class={name}
      htmlProps={{
        'role': 'tab',
        'aria-controls': props.panelId,
        get 'aria-selected'() { return val(props.selected) ? 'true' : 'false' },
        get 'aria-disabled'() { return val(props.disabled) ? 'true' : false },
        get 'tabIndex'() { return val(props.disabled) ? -1 : undefined },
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
        if (!val(props.disabled)) props.onSelect()
      } })}
    >
      {props.children}
    </Piv>
  ),
)
