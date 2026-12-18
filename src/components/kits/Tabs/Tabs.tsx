/** 组织同一区域内的标签和面板，并保留手动提交的键盘切换。 */
import { createState, For, Show, state, val, withDefault } from '@/foundation'
import type { ID, MayArray } from '@edsolater/fnkit'
import { Piv } from '../../Piv/Piv'
import type { EventCallback } from '../../Piv/on/event-listeners'
import { kit, type KitComponentContext } from '../../tools/kit'
import { createFieldElementId } from '../Field/id'
import { Tab } from '../Tab/Tab'
import { type TabsProps } from './Tabs.prop'
import './Tabs.style'

const enabledTabSelector = '[role="tab"]:not([aria-disabled="true"])'

/**
 * 生成互相关联的标签和面板 ID。
 * @param baseId - 这组标签共用的 ID
 * @param value - 区分组内各项的值
 * @param part - tab 生成标签 ID，panel 生成面板 ID
 * @returns 元素 ID，依次拼接组 ID、tab 或 panel、编码后的值
 */
function formatTabsId(baseId: MayArray<ID>, value: string, part: 'tab' | 'panel') {
  return `${String(baseId)}-${part}-${encodeURIComponent(value)}`
}

export const Tabs = kit(
  {
    name: 'Tabs',
    componentDescription: '在同一区域切换面板',
    controllerChildren: false,
  },
  // 协调标签选择、键盘焦点和面板显示
  <Value extends string>(props: TabsProps<Value>, { name }: KitComponentContext) => {
    /** 名称同时交给根与标签列表，先取一次来源，避免重复消费同一字段。 */
    const label = props.label
    const id = props.id
    const baseId = withDefault(id, createFieldElementId())
    /** 组内焦点按业务值记录，不保存生成的 DOM ID。 */
    const focusedValue = createState<string>()
    /** 当前进入 Tab 键顺序的值；选中值不可用时让给第一个启用项。 */
    const tabbableValue = state(
    // 在可用标签中确定键盘焦点
    () => {
      const preferred = val(focusedValue) ?? val(props.value)
      const enabled = val(props.items).filter(item => !item.disabled)
      return enabled.some(item => item.value === preferred) ? preferred : enabled[0]?.value
    })

    // 用方向键在标签之间移动焦点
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
            {item => (
              <Tab
                id={formatTabsId(val(baseId), item.value, 'tab')}
                panelId={formatTabsId(val(baseId), item.value, 'panel')}
                selected={val(props.value) === item.value}
                disabled={item.disabled}
                htmlProps={{ tabIndex: val(tabbableValue) === item.value ? 0 : -1 }}
                on={{ focusin: () => { if (!item.disabled) focusedValue.set(item.value) } }}
                onSelect={() => {
                  if (val(props.value) !== item.value) val(props.onChange)(item.value)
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
              id={formatTabsId(val(baseId), item.value, 'panel')}
              htmlProps={{
                'role': 'tabpanel',
                'aria-labelledby': formatTabsId(val(baseId), item.value, 'tab'),
                'hidden': val(props.value) !== item.value,
                'tabIndex': 0,
              }}
            >
              <Show when={val(props.value) === item.value}>{val(props.children)(item.value)}</Show>
            </Piv>
          )}
        </For>
      </Piv>
    )
  },
)
