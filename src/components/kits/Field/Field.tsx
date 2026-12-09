/**
 * Field 将字段标题与单个控件关联。
 *
 * 为标题与控件分配同一 ID，并通过内容流组织它们。
 *
 * 字段关联与编排留在组件，输入值仍由调用方拥有。
 */
import { check, Show, withDefault } from '@/foundation'
import { Flex } from '../Flex/Flex'
import { Label } from '../Label/Label'
import { kit } from '../../tools/kit'
import { createFieldElementId, createFieldId } from './id'
import { componentName, fieldPropDefinition, type FieldProps, type FieldController } from './Field.prop'

/**
 * 关联字段标题与单个控件。
 */
export const Field = kit<FieldProps, FieldController, typeof fieldPropDefinition>(
  {
    name: componentName,
    componentDescription: '关联字段标题与单个控件',
    propDefinition: fieldPropDefinition,
  },
  (props, { name, exposeController }) => {
    const id = createFieldId(props, createFieldElementId())
    const label = props.label
    /** 标题有值时才显示；显式 undefined 视为没有标题。 */
    const hasLabel = check(label, value => value !== undefined)
    exposeController({ id })
    return (
      <Flex shadowProps={props} class={name} $col $gap="compact">
        <Show when={hasLabel}>
          <Label for={id} tooltip={props.tooltip}>
            {withDefault(label, '')}
          </Label>
        </Show>
        {props.children}
      </Flex>
    )
  },
)
