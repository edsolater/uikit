/** 原样展示 JSON，长字段只在视觉上折行。 */
import { val } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import { componentName, type JsonProps } from './Json.prop'
import './Json.style'

export const Json = kit<JsonProps>(
  { name: componentName, componentDescription: '展示 JSON 数据' },
  (props, { name }) => (
    <Piv shadowProps={props} class={name}>{JSON.stringify(val(props.data), null, 2)}</Piv>
  ),
)
