/**
 * Field 将字段标题与单个控件关联。
 *
 * 为标题与控件分配同一 ID，并通过内容流组织它们。
 *
 * 字段关联与编排留在组件，输入值仍由调用方拥有。
 */
import { Show, val, withDefault } from '@/foundation'
import { Flow } from '../Flow/Flow'
import { Label } from '../Label/Label'
import { kit, type KitComponent } from '../../tools/kit'
import { createFieldId } from './id'
import {
  componentName,
  fieldPropDefinition,
  type FieldProps,
  type FieldController,
} from './Field.prop'

/**
 * 关联字段标题与单个控件。
 */
export const Field: KitComponent<{
  props: FieldProps
  controller: FieldController
}> = kit(
  {
    name: componentName,
    componentDescription: '关联字段标题与单个控件',
    propDefinition: fieldPropDefinition,
  },
  (props, { name, exposeController }) => {
    const id = createFieldId(props, crypto.randomUUID())
    const label = props.label
    exposeController({ id })
    return (
      <Flow shadowProps={props} class={name} $col $gap="compact">
        <Show when={val(label) !== undefined}>
          <Label for={id} tooltip={props.tooltip}>
            {withDefault(label, '')}
          </Label>
        </Show>
        {props.children}
      </Flow>
    )
  },
)
