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
export type TabsProps<Value extends string = string> = Omit<
  KitProps<{ props: TabsProps<Value>; controller: TabsController<Value> }>,
  'children' | 'label'
> & {
  label: NonNullable<KitProps['label']>
  items: Source<readonly TabsItem<Value>[]>
  value: Source<Value>
  onChange: Source<(value: Value) => void>
  children: Source<(value: Value) => JSX.Element>
}

export type TabsController<Value extends string = string> = KitController<{ props: TabsProps<Value> }>
