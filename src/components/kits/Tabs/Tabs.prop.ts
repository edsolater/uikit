/** 标签组的数据、内容工厂和受控选择协议。 */
import type { JSX, Source } from '@/foundation'
import {
  kitPropDefinition,
  type KitController,
  type KitControllerProps,
  type KitGenericProps,
  type KitProps,
} from '../../tools/kit'

export interface TabsItem<Value extends string = string> {
  value: Value
  label: string
  disabled?: boolean
}

type TabsCommonProps = Omit<KitProps, 'children' | 'label' | 'ref'> & {
  label: NonNullable<KitProps['label']>
}

/** 标签值定义选择和面板内容共用的值域。 */
export type TabsProps<Value extends string = string> = TabsCommonProps & KitControllerProps<TabsController<Value>> & {
  items: Source<readonly TabsItem<Value>[]>
  value: Source<Value>
  onChange: (value: Value) => void
  children: (value: Value) => JSX.Element
}

export const tabsPropDefinition = {
  ...kitPropDefinition,
  items: 'source',
  value: 'source',
  onChange: 'tracked-value',
  children: 'only-through-prop',
} as const

export type TabsController<Value extends string = string> = KitController<{
  props: TabsProps<Value>
  propDefinition: typeof tabsPropDefinition
}>

/** 标签组输入由每次调用提供的标签值决定。 */
export interface TabsInput extends KitGenericProps {
  item: string
  props: TabsProps<this['item']>
  commonProps: TabsCommonProps
}
