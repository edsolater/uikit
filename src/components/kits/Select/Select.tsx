/**
 * Select 表达有限选项中的单项选择。
 *
 * 保留原生字段身份，持续消费值与选项来源。
 *
 * 调用方提供选项和数据，组件保留原生选择语义。
 */
import { kit } from '../../tools/kit'
import {
  componentName,
  type SelectProps,
} from './Select.prop'
import { For, val } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import './Select.style'
import { createFieldId, useFieldId } from '../Field/id'

/**
 * 有限选项的原生单选字段，持续消费值和选项来源。
 */
export const Select = kit<SelectProps>(
  {
    name: componentName,
    componentDescription: '从有限选项中选择',
  },
  (props, { name }) => {
    const id = createFieldId(props, useFieldId())
    // For 允许缺省列表，Select 则要求明确提供选项，空数组也有效。
    function readOptions() {
      const options = val(props.options)
      if (options === undefined) throw new TypeError('Select 缺少 options')
      return options
    }
    return (
      <Piv
        as="select"
        shadowProps={props}
        class={name}
        id={id}
        htmlProps={{
          name: props.name,
          value: props.value,
          disabled: props.disabled,
          required: props.required,
        }}
        on={{
          change: ({ element }) => {
            val(props.onChange)?.((element as HTMLSelectElement).value)
          },
        }}
      >
        <For each={readOptions()} keyed={option => option.value}>
          {option => (
            <Piv as="option" class="Select-option" htmlProps={{ value: option().value, selected: val(props.value) === option().value }}>
              {option().label}
            </Piv>
          )}
        </For>
      </Piv>
    )
  },
)
