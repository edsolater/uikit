/**
 * SelectInput 是可搜索的单项选择控件。
 *
 * 呈现输入、候选和已选说明，将查询与选择动作交给调用方。
 *
 * 让业务拥有数据来源，组件统一维护候选交互和原生选择语义。
 */
import { createState, For, Show, src, val } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { kit } from '../../tools/kit'
import {
  componentName,
  type SelectInputProps,
  type SelectInputOption,
} from './SelectInput.prop'
import { Piv } from '../../Piv/Piv'
import { Button } from '../Button/Button'
import { Flex } from '../Flex/Flex'
import { Text } from '../Text/Text'
import { configPlugin } from '../../plugins/tools/configPlugin'
import { popover } from '../../plugins/kits/Popover/popover'
import { tooltip } from '../../plugins/kits/tooltip/tooltip'
import { focusable } from '../../plugins/kits/focusable/focusable'
import { createFieldElementId, createFieldId } from '../Field/id'
import './SelectInput.style'

/**
 * 搜索并选择一项；输入时调用 onQuery，选择时交付选项。
 * 点击输入框展开候选；方向键和 Enter 选择，Escape 恢复 value。
 * 未编辑时显示 value 和最多三个标签；关闭候选时调用 onClose。
 */
export const SelectInput = kit<SelectInputProps>(
  {
    name: componentName,
    componentDescription: '搜索并选择一项',
  },
  // 管理查询、翻页和选项选择
  (props, { name }) => {
    const id = createFieldId(props)
    const optionsId = createFieldElementId()
    const searchText = createState(''),
      isEditing = createState(false),
      activeOptionIndex = createState(0)
    // 查询结果变化后，所有交互与无障碍声明共用当前仍存在的活动项。
    const currentOptionIndex = srcResolveOptionIndex(props.options, activeOptionIndex)
    let inputElement: HTMLInputElement
    const { plugins: popover_, controller: popoverController } = configPlugin(popover, {
      trigger: { triggerAction: false },
      body: {
        $anchorPosition: 'bottom',
        $anchorGap: 'sm',
        autoFocus: false,
        // 关闭候选时退出编辑
        onToggle: ({ open }) => {
          if (!open) {
            isEditing.set(false)
            val(props.onClose)?.()
          }
        },
      },
    })
    /**
     * 允许搜索时，展开候选先用空字符串查询。
     */
    const openOptions = () => {
      if (!val(popoverController.isOpen)) {
        activeOptionIndex.set(0)
        if (val(props.searchable) !== false) val(props.onQuery)?.('')
        popoverController.showPopover()
      }
    }
    /**
     * 提交所选项并关闭候选。
     * @param option - 要提交的候选项
     */
    const selectOption = (option: SelectInputOption) => {
      isEditing.set(false)
      val(props.onSelect).call(props, option)
      popoverController.hidePopover()
    }
    const { plugin: focusable_ } = configPlugin(focusable, { includeChildren: true })
    return (
      <>
        <Piv
          class={name}
          shadowProps={props}
          use={[popover_.trigger, focusable_]}
          on={{
            // 聚焦输入框并展开选项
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
              'readOnly': val(props.searchable) === false,
              'role': 'combobox',
              'aria-autocomplete': val(props.searchable) === false ? 'none' : 'list',
              'aria-controls': optionsId,
              'aria-expanded': val(popoverController.isOpen) ? 'true' : 'false',
              'aria-activedescendant': val(popoverController.isOpen) && val(currentOptionIndex) !== undefined
                ? `${optionsId}-${val(currentOptionIndex)}`
                : false,
            }}
            on={{
              // 允许搜索时更新搜索词，展开候选并定位到首项
              input: ({ element }) => {
                if (val(props.searchable) === false) return
                const value = (element as HTMLInputElement).value
                searchText.set(value)
                isEditing.set(true)
                activeOptionIndex.set(0)
                val(props.onQuery)?.(value)
                if (!val(popoverController.isOpen)) popoverController.showPopover()
              },
              keydown: {
                passive: false,
                // 处理候选列表中的键盘导航和选择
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
          <Show when={!val(isEditing)}>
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
        <Piv class="SelectInput-options" use={popover_.body}>
          <Piv if={Boolean(val(props.message))} class="SelectInput-message">
            {props.message}
          </Piv>
          <Piv class="SelectInput-list" id={optionsId} htmlProps={{ role: 'listbox' }}>
            <For each={props.options}>
              {(option, index) => (
                <Piv
                  as="button"
                  class="SelectInput-option"
                  style={declareTokenStyles({ optionSelected: index() === val(currentOptionIndex) ? 1 : 0 })}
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
          <Show when={val(props.pagination)}>
            {/* 切页按钮共用当前分页来源，点击时读取最新页码。 */}
            {pagination => {
              /**
               * 切换相邻页，重置候选位置并把焦点交还输入框。
               * @param direction - 前一页为 -1，后一页为 1
               * @example
               * changePage(1) // 下一页
               */
              function changePage(direction: -1 | 1) {
                activeOptionIndex.set(0)
                pagination().onPageChange(val(pagination().page) + direction)
                inputElement.focus()
              }
              return (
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
                      onClick={() => changePage(-1)}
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
                      onClick={() => changePage(1)}
                    >
                      下一页
                    </Button>
                  </Flex>
                </Piv>
              )
            }}
          </Show>
        </Piv>
      </>
    )
  },
)

/** 候选变少时把下标限制在列表内，空列表没有活动项。 */
const srcResolveOptionIndex = src((options: readonly SelectInputOption[], activeIndex: number) =>
  options.length > 0 ? Math.min(activeIndex, options.length - 1) : undefined,
)
