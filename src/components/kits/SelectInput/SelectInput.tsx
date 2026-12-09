/**
 * SelectInput 是可搜索的单项选择控件。
 *
 * 呈现输入、候选和已选说明，将查询与选择动作交给调用方。
 *
 * 让业务拥有数据来源，组件统一维护候选交互和原生选择语义。
 */
import { check, createState, For, Show, src, state, val } from '@/foundation'
import { kit } from '../../tools/kit'
import {
  componentName,
  selectInputPropDefinition,
  type SelectInputProps,
  type SelectInputController,
  type SelectInputOption,
} from './SelectInput.prop'
import { Piv } from '../../Piv/Piv'
import { Button } from '../Button/Button'
import { Flex } from '../Flex/Flex'
import { Text } from '../Text/Text'
import { createPopoverPlugins } from '../../plugins/kits/Popover/popover'
import { tooltip } from '../../plugins/kits/tooltip/tooltip'
import { focusable } from '../../plugins/kits/focusable/focusable'
import { createFieldElementId, createFieldId, useFieldId } from '../Field/id'
import './SelectInput.style'

/**
 * 搜索并选择一项；输入时调用 onQuery，选择时交付选项。
 * 点击输入框展开候选；方向键和 Enter 选择，Escape 恢复 value。
 * 未编辑时显示 value 和最多三个标签；关闭候选时调用 onClose。
 */
export const SelectInput = kit<SelectInputProps, SelectInputController, typeof selectInputPropDefinition>(
  {
    name: componentName,
    componentDescription: '搜索并选择一项',
    propDefinition: selectInputPropDefinition,
  },
  (props, { name }) => {
    const id = createFieldId(props, useFieldId())
    const optionsId = createFieldElementId()
    const searchText = createState(''),
      isEditing = createState(false),
      activeOptionIndex = createState(0)
    // 查询结果变化后，所有交互与无障碍声明共用当前仍存在的活动项。
    const currentOptionIndex = srcResolveOptionIndex(props.options, activeOptionIndex)
    /** 说明有内容时才提供消息区，空值不占位。 */
    const hasMessage = check(props.message, Boolean)
    /** 输入框未在编辑时显示已选标签。 */
    const isNotEditing = check(isEditing, editing => !editing)
    let inputElement: HTMLInputElement
    const { plugins: popoverPlugins, controller: popoverController } = createPopoverPlugins({
      trigger: { triggerAction: false },
      body: {
        $anchorPosition: 'bottom',
        $anchorGap: 'sm',
        autoFocus: false,
        onToggle: ({ open }) => {
          if (!open) {
            isEditing.set(false)
            props.onClose?.()
          }
        },
      },
    })
    /**
     * 展开候选时请求完整列表。
     */
    const openOptions = () => {
      if (!val(popoverController.isOpen)) {
        activeOptionIndex.set(0)
        if (props.searchable !== false) props.onQuery?.('')
        popoverController.showPopover()
      }
    }
    const activeDescendant = state(() => {
      if (!val(popoverController.isOpen)) return undefined
      const index = val(currentOptionIndex)
      return index === undefined ? undefined : `${optionsId}-${index}`
    })
    /**
     * 提交所选项并关闭候选。
     */
    const selectOption = (option: SelectInputOption) => {
      isEditing.set(false)
      props.onSelect(option)
      popoverController.hidePopover()
    }
    const { plugin: letFocusable } = focusable({ includeChildren: true })
    return (
      <>
        <Piv
          class={name}
          shadowProps={props}
          use={[popoverPlugins.trigger, letFocusable]}
          on={{
            click: () => {
              inputElement.focus()
              openOptions()
            },
          }}
        >
          <Piv
            as="input"
            class="SelectInput-input"
            id={id}
            domRef={element => {
              inputElement = element
            }}
            htmlProps={{
              'value': val(isEditing) ? searchText : props.value,
              'readOnly': props.searchable === false,
              'role': 'combobox',
              'aria-autocomplete': props.searchable === false ? 'none' : 'list',
              'aria-controls': optionsId,
              'aria-expanded': val(popoverController.isOpen) ? 'true' : 'false',
              'aria-activedescendant': activeDescendant,
            }}
            on={{
              input: ({ element }) => {
                if (props.searchable === false) return
                const value = (element as HTMLInputElement).value
                searchText.set(value)
                isEditing.set(true)
                activeOptionIndex.set(0)
                props.onQuery?.(value)
                if (!val(popoverController.isOpen)) popoverController.showPopover()
              },
              keydown: {
                passive: false,
                callback: ({ event }) => {
                  const key = event.key,
                    options = val(props.options),
                    currentIndex = val(currentOptionIndex)
                  if (key === 'ArrowDown') {
                    event.preventDefault()
                    if (!val(popoverController.isOpen)) openOptions()
                    else if (currentIndex !== undefined)
                      activeOptionIndex.set(Math.min(currentIndex + 1, options.length - 1))
                  }
                  if (key === 'ArrowUp') {
                    event.preventDefault()
                    if (currentIndex !== undefined) activeOptionIndex.set(Math.max(currentIndex - 1, 0))
                  }
                  if (key === 'Enter' && val(popoverController.isOpen) && currentIndex !== undefined) {
                    event.preventDefault()
                    selectOption(options[currentIndex]!)
                  }
                  if (key === 'Escape') {
                    isEditing.set(false)
                    popoverController.hidePopover()
                  }
                },
              },
            }}
          />
          <Show when={isNotEditing}>
            <For each={val(props.tags)?.slice(0, 3)}>
              {tag => (
                <Piv as="span" class="SelectInput-tag" use={tooltip({ content: tag.tooltip })}>
                  {tag.label}
                </Piv>
              )}
            </For>
          </Show>
          <Piv as="span" htmlProps={{ 'aria-hidden': 'true' }}>
            ▾
          </Piv>
        </Piv>
        <Piv class="SelectInput-options" use={popoverPlugins.body}>
          <Piv if={hasMessage} class="SelectInput-message">
            {props.message}
          </Piv>
          <Piv class="SelectInput-list" id={optionsId} htmlProps={{ role: 'listbox' }}>
            <For each={props.options}>
              {(option, index) => (
                <Piv
                  as="button"
                  class="SelectInput-option"
                  id={`${optionsId}-${index()}`}
                  htmlProps={{
                    'type': 'button',
                    'role': 'option',
                    'aria-selected': index() === val(currentOptionIndex) ? 'true' : 'false',
                    'title': option.detail,
                  }}
                  on={{ click: () => selectOption(option) }}
                >
                  {option.label}
                </Piv>
              )}
            </For>
          </Piv>
          <Show when={props.pagination}>
            {pagination => (
              <Piv
                label="候选分页"
                if={pagination().hideOnSinglePage === false || val(pagination().total) > val(pagination().pageSize)}
                htmlProps={{ role: 'group' }}
              >
                <Flex $gap="0.5rem">
                  <Button
                    small
                    plain
                    htmlProps={{ type: 'button' }}
                    disabled={val(pagination().page) <= 1}
                    onClick={() => {
                      activeOptionIndex.set(0)
                      pagination().onPageChange(val(pagination().page) - 1)
                      inputElement.focus()
                    }}
                  >
                    上一页
                  </Button>
                  <Text
                    $small
                  >{`${val(pagination().page)} / ${Math.max(1, Math.ceil(val(pagination().total) / val(pagination().pageSize)))} · 共 ${val(pagination().total)} 项`}</Text>
                  <Button
                    small
                    plain
                    htmlProps={{ type: 'button' }}
                    disabled={val(pagination().page) * val(pagination().pageSize) >= val(pagination().total)}
                    onClick={() => {
                      activeOptionIndex.set(0)
                      pagination().onPageChange(val(pagination().page) + 1)
                      inputElement.focus()
                    }}
                  >
                    下一页
                  </Button>
                </Flex>
              </Piv>
            )}
          </Show>
        </Piv>
      </>
    )
  },
)

/** 跟随候选列表收束活动位置，空列表没有活动项。 */
const srcResolveOptionIndex = src((options: readonly SelectInputOption[], activeIndex: number) =>
  options.length > 0 ? Math.min(activeIndex, options.length - 1) : undefined,
)
