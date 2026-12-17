/**
 * Loop 的输入与实例控制协议。
 *
 * 声明列表条目、内容工厂和空状态，保持条目类型与精确 ref 对应。
 *
 * 字段定义紧邻输入声明，组件实现按这份契约创建内容。
 */
import {
  kitPropDefinition,
  type KitProps,
  type KitPropDefinition,
  type KitController,
  type KitControllerProps,
  type KitGenericProps,
} from '../../tools/kit'
import type { Accessor, JSX, Source } from '@/foundation'

/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'Loop'

/** 列表来源与条目内容；内容工厂只由上游提供。 */
type LoopCommonProps = Omit<KitProps, 'children' | 'ref'> & {
  fallback?: JSX.Element
}

export type LoopProps<Item> = LoopCommonProps & KitControllerProps<LoopController<Item>> & {
  each: Source<Item[]>
  children: (item: Item, index: Accessor<number>) => JSX.Element
}

/** 组件自有输入的读取方式。 */
const loopOwnPropDefinition = {
  each: 'source',
  children: 'only-through-prop',
  fallback: 'untracked-value',
} as const

/** 完整字段协议，公共输入由 Kit 提供。 */
export type LoopPropDefinition = KitPropDefinition<typeof loopOwnPropDefinition>

/** 运行时协议与输入类型共同约束读取方式。 */
export const loopPropDefinition: LoopPropDefinition = {
  ...kitPropDefinition,
  ...loopOwnPropDefinition,
}

/** 指定条目类型的列表输入控制。 */
export interface LoopController<Item> extends KitController<{
  props: LoopProps<Item>
  propDefinition: LoopPropDefinition
}> {}

/** 列表输入由每次调用提供的条目类型决定。 */
export interface LoopInput extends KitGenericProps {
  props: LoopProps<this['item']>
  commonProps: LoopCommonProps
}
