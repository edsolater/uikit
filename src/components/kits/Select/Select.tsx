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
import { createFieldId } from '../Field/id'

/**
 * 有限选项的原生单选字段，持续消费值和选项来源。
 */
export const Select = kit<SelectProps>(
  {
    name: componentName,
    componentDescription: '从有限选项中选择',
  },
  // 关联表单字段并同步下拉选项
  (props, { name, addController }) => {
    const id = createFieldId(props)
    /**
     * 读取下拉选项。允许空数组，取值为 undefined 时抛 TypeError。
     * @returns 当前可选项列表
     */
    function readOptions() {
      const options = val(props.options)
      if (options === undefined) throw new TypeError('Select 缺少 options')
      return options
    }
    const change = (value: string) => {
      val(props.onChange)?.(value)
    }
    addController({
      // 只把有效的新选择交给调用方。
      select(value: string) {
        if (val(props.disabled) || val(props.value) === value) return
        if (readOptions().some(option => option.value === value)) change(value)
      },
    })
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
          change: ({ element }) => change((element as HTMLSelectElement).value),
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
