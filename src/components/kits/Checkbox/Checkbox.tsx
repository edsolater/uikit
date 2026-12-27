/**
 * Checkbox 表达带可点击标题的二态选择。
 *
 * 消费选中状态并传回原生交互结果。
 *
 * 选项标题与字段状态属于组件，业务选择规则留给调用方。
 */
import { val } from '@/foundation'
import { kit } from '../../tools/kit'
import { componentName, type CheckboxProps } from './Checkbox.prop'
import { Label } from '../Label/Label'
import { Piv } from '../../Piv/Piv'
import { createFieldElementId, createFieldId } from '../Field/id'
import './Checkbox.style'

/**
 * 带可点击标题的二态表单选择。
 */
export const Checkbox = kit<CheckboxProps>(
  {
    name: componentName,
    componentDescription: '切换二态选项',
  },
  // 关联复选框与标签，同步勾选状态
  (props, { name, addController }) => {
    const id = createFieldId(props, createFieldElementId())
    const label = props.label
    const change = (checked: boolean) => {
      val(props.onChange)?.(checked)
    }
    addController({
      toggle() {
        if (!val(props.disabled)) change(!val(props.checked))
      },
    })
    return (
      <Piv shadowProps={props} class={name}>
        <Piv
          as="input"
          class="Checkbox-input"
          id={id}
          htmlProps={{
            type: 'checkbox',
            name: props.name,
            checked: props.checked,
            disabled: props.disabled,
            required: props.required,
          }}
          on={{
            change: ({ element }) => change((element as HTMLInputElement).checked),
          }}
        />
        <Label for={id} tooltip={props.tooltip}>
          {label}
        </Label>
      </Piv>
    )
  },
)
