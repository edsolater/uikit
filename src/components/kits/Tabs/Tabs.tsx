/** 组织同一区域内的标签和面板，并保留手动提交的键盘切换。 */
import { createState, For, Show, src, state, val } from '@/foundation'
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
    /** 名称同时交给根与标签列表，先取一次来源，避免重复消费同一字段。 */
    const label = props.label
    const id = props.id
    const generatedId = createFieldElementId()
    /** 标签与面板共用一处 ID 组成规则；id 仍是来源，由使用属性时读取。 */
    const srcTabsId = src((id: unknown, value: string, part: 'tab' | 'panel') =>
      `${String(id ?? generatedId)}-${part}-${encodeURIComponent(value)}`,
    )
    /** 组内焦点按业务值记录，不保存生成的 DOM ID。 */
    const focusedValue = createState<string>()
    /** 当前进入 Tab 键顺序的值；选中值不可用时让给第一个启用项。 */
    const tabbableValue = state(() => {
      const preferred = val(focusedValue) ?? val(props.value)
      const enabled = val(props.items).filter(item => !item.disabled)
      return enabled.some(item => item.value === preferred) ? preferred : enabled[0]?.value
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
            focusout: ({ element, event }) => {
              if (!element.contains(event.relatedTarget as Node | null)) focusedValue.set(undefined)
            },
          }}
        >
          <For each={props.items}>
            {item => {
              const tabId = srcTabsId(id, item.value, 'tab')
              const panelId = srcTabsId(id, item.value, 'panel')
              return (
                <Tab
                  id={tabId}
                  panelId={panelId}
                  selected={val(props.value) === item.value}
                  disabled={item.disabled}
                  htmlProps={{ tabIndex: val(tabbableValue) === item.value ? 0 : -1 }}
                  on={{ focusin: () => { if (!item.disabled) focusedValue.set(item.value) } }}
                  onSelect={() => {
                    if (val(props.value) !== item.value) props.onChange(item.value)
                  }}
                >
                  {item.label}
                </Tab>
              )
            }}
          </For>
        </Piv>
        <For each={props.items}>
          {item => {
            const panelId = srcTabsId(id, item.value, 'panel')
            const labelledBy = srcTabsId(id, item.value, 'tab')
            return (
              <Piv
                id={panelId}
                htmlProps={{
                  'role': 'tabpanel',
                  'aria-labelledby': labelledBy,
                  'hidden': val(props.value) !== item.value,
                  'tabIndex': 0,
                }}
              >
                <Show when={val(props.value) === item.value}>{props.children(item.value)}</Show>
              </Piv>
            )
          }}
        </For>
      </Piv>
    )
  },
)

export const Tabs = tabsComponent as unknown as TabsComponent
