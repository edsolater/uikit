/** 组织同一区域内的标签和面板，并保留手动提交的键盘切换。 */
import { createState, For, Show, state, val } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import type { EventCallback } from '../../Piv/on/event-listeners'
import { kit } from '../../tools/kit'
import { createFieldElementId } from '../Field/id'
import { Tab } from '../Tab/Tab'
import { tabsPropDefinition, type TabsComponent, type TabsController, type TabsProps } from './Tabs.prop'
import './Tabs.style'

const enabledTabSelector = '[role="tab"]:not([aria-disabled="true"])'

const tabsComponent = kit<TabsProps, TabsController, typeof tabsPropDefinition>(
  {
    name: 'Tabs',
    componentDescription: '在同一区域切换面板',
    propDefinition: tabsPropDefinition,
  },
  (props, { name }) => {
    const label = props.label
    const id = props.id
    const generatedId = createFieldElementId()
    const focusedId = createState<string>()
    const tabId = (value: string) => `${val(id) ?? generatedId}-tab-${encodeURIComponent(value)}`
    const panelId = (value: string) => `${val(id) ?? generatedId}-panel-${encodeURIComponent(value)}`
    const tabbableId = state(() => {
      const preferredId = val(focusedId) ?? tabId(val(props.value))
      const enabled = val(props.items).filter(item => !item.disabled)
      return enabled.some(item => tabId(item.value) === preferredId)
        ? preferredId
        : enabled[0] && tabId(enabled[0].value)
    })

    const moveFocus: EventCallback<'keydown'> = ({ element, event }) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return

      const enabled = Array.from(element.querySelectorAll<HTMLElement>(`:scope > ${enabledTabSelector}`))
      const current = enabled.findIndex(tab => tab === event.target)
      if (current === -1) return

      let next = current
      switch (event.key) {
        case 'Home':
          next = 0
          break
        case 'End':
          next = enabled.length - 1
          break
        case 'ArrowLeft':
          next = (current - 1 + enabled.length) % enabled.length
          break
        case 'ArrowRight':
          next = (current + 1) % enabled.length
          break
      }
      event.preventDefault()
      enabled[next]?.focus()
    }

    return (
      <Piv shadowProps={props} class={name} id={id}>
        <Piv
          class="Tabs-list"
          label={label}
          htmlProps={{ role: 'tablist' }}
          on={{
            keydown: { passive: false, callback: moveFocus },
            focusin: ({ element, event }) => {
              const tab = event.target
              if (tab instanceof HTMLElement && tab.parentElement === element && tab.matches(enabledTabSelector)) {
                focusedId.set(tab.id)
              }
            },
            focusout: ({ element, event }) => {
              if (!element.contains(event.relatedTarget as Node | null)) focusedId.set(undefined)
            },
          }}
        >
          <For each={props.items}>
            {item => (
              <Tab
                id={tabId(item.value)}
                panelId={panelId(item.value)}
                selected={val(props.value) === item.value}
                disabled={item.disabled}
                htmlProps={{ get tabIndex() { return val(tabbableId) === tabId(item.value) ? 0 : -1 } }}
                onSelect={() => {
                  if (val(props.value) !== item.value) props.onChange(item.value)
                }}
              >
                {item.label}
              </Tab>
            )}
          </For>
        </Piv>
        <For each={props.items}>
          {item => (
            <Piv
              id={panelId(item.value)}
              htmlProps={{
                'role': 'tabpanel',
                get 'aria-labelledby'() { return tabId(item.value) },
                get 'hidden'() { return val(props.value) !== item.value },
                'tabIndex': 0,
              }}
            >
              <Show when={val(props.value) === item.value}>{props.children(item.value)}</Show>
            </Piv>
          )}
        </For>
      </Piv>
    )
  },
)

export const Tabs = tabsComponent as unknown as TabsComponent
