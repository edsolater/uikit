/**
 * Field 将字段标题与单个控件关联。
 *
 * 让标签的 for 指向控件的 id，用 Flex 纵向排列标题和内容。
 *
 * 字段关联与编排留在组件，输入值仍由调用方拥有。
 */
import { Show, val, withDefault } from '@/foundation'
import { Flex } from '../Flex/Flex'
import { Label } from '../Label/Label'
import { kit } from '../../tools/kit'
import { createFieldElementId, createFieldId } from './id'
import { componentName, type FieldProps } from './Field.prop'
import './Field.style'

/**
 * 关联字段标题与单个控件。
 */
export const Field = kit<FieldProps>(
  {
    name: componentName,
    componentDescription: '关联字段标题与单个控件',
  },
  // 让标签和输入控件共用字段标识
  (props, { name, exposeController }) => {
    const id = createFieldId(props, createFieldElementId())
    const label = props.label
    exposeController({ id })
    return (
      <Flex shadowProps={props} class={name} $col $gap="compact">
        <Show when={val(label) !== undefined}>
          <Label for={id} tooltip={props.tooltip}>
            {withDefault(label, '')}
          </Label>
        </Show>
        {props.children}
      </Flex>
    )
  },
)
