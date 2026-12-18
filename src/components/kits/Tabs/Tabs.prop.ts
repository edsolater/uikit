/** 标签组的数据、内容工厂和受控选择协议。 */
import type { JSX, Source } from '@/foundation'
import {
  type KitController,
  type KitProps,
} from '../../tools/kit'

export interface TabsItem<Value extends string = string> {
  value: Value
  label: string
  disabled?: boolean
}

/** 标签值定义选择和面板内容共用的值域。 */
export type TabsProps<Value extends string = string> = KitProps<{
  controller: TabsController<Value>
  props: {
    /** 必填。标签组名称。 */
    label: string | Source<string | undefined>[]
    /** 必填。可切换的标签。 */
    items: readonly TabsItem<Value>[]
    /** 必填。当前选中的标签值。 */
    value: Value
    /** 必填。用户切换标签时接收新值。 */
    onChange: (value: Value) => void
    /** 必填。按标签值生成面板内容。 */
    children: (value: Value) => JSX.Element
  }
}>

export type TabsController<Value extends string = string> = KitController<{ props: TabsProps<Value> }>
