/** 标签组的数据、内容工厂和受控选择协议。 */
import type { JSX, Source } from '@/foundation'
import {
  kitPropDefinition,
  type KitController,
  type KitGenericProps,
  type KitProps,
} from '../../tools/kit'

export interface TabsItem<Value extends string = string> {
  value: Value
  label: string
  disabled?: boolean
}

/** 标签值定义选择和面板内容共用的值域。 */
export type TabsProps<Value extends string = string> = Omit<
  KitProps<{ controller: TabsController<Value> }>,
  'children' | 'label'
> & {
  label: NonNullable<KitProps['label']>
  items: Source<readonly TabsItem<Value>[]>
  value: Source<Value>
  onChange: (value: Value) => void
  children: (value: Value) => JSX.Element
}

export const tabsOwnPropDefinition = {
  label: 'source',
  items: 'source',
  value: 'source',
  onChange: 'tracked-value',
  children: 'only-through-prop',
} as const

/** @deprecated 新定义由 Kit 合入公共字段。 */
export const tabsPropDefinition = { ...kitPropDefinition, ...tabsOwnPropDefinition }

export type TabsController<Value extends string = string> = KitController<{ props: TabsProps<Value> }>

/** @deprecated 业务泛型已由组件的渲染函数直接提供。 */
export interface TabsInput extends KitGenericProps {
  item: string
  props: TabsProps<this['item']>
}
