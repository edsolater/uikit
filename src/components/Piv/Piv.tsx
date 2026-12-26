/**
 * Piv 是声明来源与插件的管理入口。
 *
 * 创建前组织直接声明、shadowProps 与 Plugin，选择 as／if 来源，并把实例名称转换为根元素的无障碍名称。
 *
 * 管理语义在本层完成，Dode 只绑定原生声明；两者共用一个真实元素。
 */
import { toArray, type MayArray } from '@edsolater/fnkit'
import { val, type JSX, type Source, type MayArraySource } from '@/foundation'
import { createComponent, untrack } from '@/foundation'
import { resolvePivLabel } from './label'
import type { HTMLPropsRecord } from './html-props'
import { readTerminalProps } from '../tools/propsDeclaration/shadowProps'
import { Dode, type ChildTransformProps, type DodeDOMProps } from './Dode'
import type { PivSupportedElementTag, PivTag } from './domMap'
import { pivPropAccumulation, type ShadowProps } from './plugin/mergePivProps'
import type { UseInput } from '../tools/propsDeclaration/plugins'

/** 组合底层原生输入与本层实例名称、声明来源和附加能力。 */
export interface PivProps<
  Tag extends PivTag = 'div',
> extends DodeDOMProps<Tag> {
  /**
   * 具体 Component 实例使用的业务名称或用途，属于 PivProps。
   * Component 本身的职责 componentDescription 属于 KitOptions。
   * 支持静态、响应式与列表输入，列表按空格连接，由本层转换为根元素的 aria-label。
   */
  label?: MayArraySource<string | undefined>
  /** 上层组件转交的低优先级声明，接受一份或一维数组。 */
  shadowProps?: Source<MayArray<ShadowProps<Tag>> | undefined>
  /**
   * 对应插件是交互能力的唯一声明入口。JSX 中可写 `use={clickable()}`。组件逻辑中用 `configPlugin` 配置 `clickable`、`focusable` 或 `draggable`。
   * 函数和数组可以嵌套。函数收到共享的 Props Promise 代理，解析前只传递字段引用。
   * `as` 只选择宿主。`as="button"` 也须接入 Clickable，由它复用原生激活。这是组件实现约定。
   */
  use?: Source<UseInput<PivProps<Tag>> | undefined>
}

/** 内部转换只接收直接子内容，不加入 Kit 的通用 Props。 */
type PivInput<Tag extends PivTag> = PivProps<Tag> |
  (Omit<PivProps<Tag>, 'children'> & ChildTransformProps)

/**
 * 创建前展开声明与 Plugin，将实例 label 转换为低优先级原生名称。
 * 显式 htmlProps 的命名优先；Dode 只消费转换后的原生声明，不接收 label。
 * @param props - 本层输入和插件声明
 * @returns 展开声明后的节点
 * @example
 * PivInternal(props) // 应用插件后创建节点
 */
export function PivInternal<Tag extends PivSupportedElementTag = 'div'>(
  props: PivInput<Tag>,
): JSX.Element {
  /** 直接输入沿用原对象；有补充来源时，终端按本元素的身份消费它们。 */
  const terminalProps = readTerminalProps(props, pivPropAccumulation)
  if (!untrack(() => 'label' in terminalProps)) return createComponent(Dode, terminalProps)

  /** 实例名称提供默认 aria-label，初次纳入终端 Props 的 htmlProps 可覆盖该名称。 */
  const hasDeclaredHTMLProps = untrack(() => 'htmlProps' in terminalProps)
  /** 固定投射记录随实例复用，名称仍在实际消费时读取，显式 HTML 声明排在它后面。 */
  const labelProps: HTMLPropsRecord<Tag> = {}
  labelProps['aria-label'] = () => resolvePivLabel(terminalProps.label)
  /**
   * 对外只呈现原生声明字段，label 投射到 htmlProps，不直接交给 Dode。
   * 构造这个视图时不读取字段 Source。Dode 消费 htmlProps 时才通过 getter 取值，异步等待归该绑定。
   */
  const nativeProps = new Proxy({} as PivInput<Tag>, {
    has: (_, key) => key !== 'label' && (key === 'htmlProps' || key in terminalProps),
    // 读取节点字段，单独处理实例标签
    get(_, key) {
      if (key === 'label') return undefined
      if (key !== 'htmlProps') return Reflect.get(terminalProps, key)
      return hasDeclaredHTMLProps
        ? [labelProps, ...toArray(val(terminalProps.htmlProps))]
        : labelProps
    },
  })
  return createComponent(Dode, nativeProps)
}

/** 对外公开的原生组件输入。 */
export const Piv: <Tag extends PivSupportedElementTag = 'div'>(props: PivProps<Tag>) => JSX.Element = PivInternal
