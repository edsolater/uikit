/**
 * Loop 的输入与实例控制协议。
 *
 * 声明列表条目、内容工厂和空状态，保持条目类型与精确 ref 对应。
 *
 * 组件实现按这份输入契约创建内容。
 */
import {
  type KitProps,
  type KitController,
} from '../../tools/kit'
import type { Accessor, JSX, Source } from '@/foundation'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Loop'

/** 列表来源与条目内容工厂共用同一个条目类型。 */
export type LoopProps<Item> = Omit<KitProps<{ props: LoopProps<Item>; controller: LoopController<Item> }>, 'children'> & {
  /** 可由补充声明提供，列表提交前必须取得条目。 */
  each?: Source<Item[]>
  fallback?: Source<JSX.Element>
  children: Source<(item: Item, index: Accessor<number>) => JSX.Element>
}

/** 指定条目类型的列表输入控制。 */
export interface LoopController<Item> extends KitController<{ props: LoopProps<Item> }> {}
