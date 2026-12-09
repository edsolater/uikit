/** 交付单个面板标签的名称、当前状态和激活行为。 */
import { state, val } from '@/foundation'
import { toArray } from '@edsolater/fnkit'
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
  (props, { name }) => {
    const suppliedHtmlProps = props.htmlProps
    const requiredHtmlProps = {
      'type': 'button',
      'role': 'tab',
      'aria-selected': state(() => val(props.selected) ? 'true' : 'false'),
      'aria-controls': props.panelId,
      'disabled': props.disabled,
    } as const

    return (
      <Piv
        as="button"
        shadowProps={props}
        class={name}
        htmlProps={state(() => [requiredHtmlProps, ...toArray(val(suppliedHtmlProps))])}
        use={clickable({ onClick: () => props.onSelect() })}
      >
        {props.children}
      </Piv>
    )
  },
)
