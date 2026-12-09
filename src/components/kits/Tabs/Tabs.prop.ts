/** 标签组的数据、内容工厂和受控选择协议。 */
import type { JSX, Source } from '@/foundation'
import {
  kitPropDefinition,
  type ControllerRegistry,
  type KitController,
  type KitInputProps,
  type KitProps,
} from '../../tools/kit'
import type { ControllerProps } from '../../tools/propDefinition'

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

/** 每份数据独立推导标签值；实例集合只公开共同的输入。 */
export interface TabsComponent {
  <Value extends string>(props: KitInputProps<TabsProps<Value>, TabsController<Value>>): JSX.Element
  controllers: ControllerRegistry<{
    controller: {
      props: ControllerProps<Omit<TabsProps, 'items' | 'value' | 'onChange' | 'children' | 'ref'>>
    }
  }>
}
