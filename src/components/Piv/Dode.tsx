/**
 * Dode 是元素声明的执行者。
 *
 * 处理创建时的 as、按需启用的 if，以及 DOM 字段绑定。
 *
 * 来源和插件已由 Piv 在创建前组织，绑定归所属存活作用域，显隐不增加 DOM 层。
 */
import { toArray, type ID, type MayArray } from '@edsolater/fnkit'
import {
  type JSX,
  type Source,
  createRenderEffect,
  onCleanup,
  createComponent,
  useContext,
  val,
} from '@/foundation'
import { children, insert, mapArray } from '@/foundation'
import { getOwner, runWithOwner, untrack } from '@/foundation'

import { consumeClassName, type ClassNameList } from './className'
import {
  domMap,
  type CreatePivElement,
  type PivSupportedElementTag,
  type PivTag,
} from './domMap'
import { consumeHTMLProps, type HTMLPropsList } from './html-props'
import { consumeStyle, type StyleList } from './style-binding'
import { consumeId } from './id'
import { ElementDeclarationsContext, type ElementDeclarations } from './elementDeclarations'
import {
  toEventListenersList,
  type EventListeners,
} from './on/event-declarations'
import { consumeEventListeners } from './on/event-listeners'
import { consumeDomRefs, type PivDomRef } from './domRef'
import { normalizeJSXChildren, normalizeJSXValue, type JSXable } from '../tools/toJSX'

/** 底层 DOM 声明契约；Piv 组合该契约，不重复定义或解析字段。 */
export type DodeDOMProps<Tag extends PivTag = 'div'> = {
  /** 首次创建时确定元素类型，默认 div；之后保持固定。 */
  as?: Source<Tag | undefined>
  /** 首次创建时包裹整个宿主，显隐和位置变化由外层一起承担。 */
  wrapOutside?: Source<((element: HTMLElement) => JSX.Element) | undefined>
  /** 属性存在时启用条件显隐；首次显示创建一次，之后复用同一元素。 */
  if?: Source<boolean>
  /** 全局身份，支持 Source 与列表，沿来源合并规则消费。 */
  id?: Source<MayArray<ID> | undefined>
  /** 字符串、列表、条件 token 对象或整体 Source。 */
  class?: ClassNameList
  /**
   * 底层 CSS 逃生舱，接受普通 style、列表或整体 Source，按字段订阅。
   * 不推荐作为常规组件样式入口；优先在 Kit 组件的 styles.ts 定义样式，通过美元属性表达必要差异。
   * 仅在组件样式能力无法满足必要需求时，作为最后手段使用。
   */
  style?: StyleList
  /** 原生 HTML 字段和 attr:/prop:；不接管专用 class/style/on/domRef/children。 */
  htmlProps?: HTMLPropsList<Tag>
  /**
   * 订阅 DOM 事件，监听生命周期归原始声明。`on.click` 也可接收后代冒泡的点击。
   * 组件自身的交互能力由 Piv 的 `use` 声明。
   */
  on?: Source<EventListeners | undefined>
  /** 初始化字段后取得真实 DOM 的命令式入口。 */
  domRef?: Source<PivDomRef<Tag> | undefined>
  /** 普通 JSX、bigint、symbol 或整体可替换的 Source。 */
  children?: Source<JSXable>
}

/** 组件内部可在归一为 JSX 前将已读取的子值转换成可渲染内容。 */
export type ChildTransformProps = {
  children?: unknown
  /**
   * 转换子内容。
   * @param value - 转换前的子内容
   * @returns 交给渲染器的内容
   */
  _transformChild: (value: unknown) => JSXable
}

/** Dode 接受普通子内容，或带有内部转换的原始输入。 */
type DodeProps<Tag extends PivTag> = DodeDOMProps<Tag> |
  (Omit<DodeDOMProps<Tag>, 'children'> & ChildTransformProps)

/**
 * 按显示来源创建并切换节点，首次显示后保持同一真实元素及其类型。
 * @param props - 标签、显示条件和节点声明
 * @returns 跟随显示条件切换的节点
 * @example
 * Dode(props) // 首次显示时创建节点
 */
export function Dode<Tag extends PivTag>(
  props: DodeProps<Tag>,
): JSX.Element {
  /** Kit 向这个真实根元素交付的声明；子元素有自己的声明范围。 */
  const inheritedDeclarations = useContext(ElementDeclarationsContext)
  /** 有同根交接时，一次确定两种累加字段各自由哪些声明提供。普通元素直接使用自己的 Props。 */
  const inheritedAndLocalProps = inheritedDeclarations.length ? [...inheritedDeclarations, props] : undefined
  /** 样式和原生属性分别保留自己的来源；只有这些声明可在之后更新对应值。 */
  const styleSources = inheritedAndLocalProps &&
    untrack(() => inheritedAndLocalProps.filter(source => 'style' in source))
  /** HTML 合并顺序与样式相同，来源可以不同。 */
  const htmlPropSources = inheritedAndLocalProps &&
    untrack(() => inheritedAndLocalProps.filter(source => 'htmlProps' in source))

  /** 首次渲染只确定需要绑定的字段。字段值留到首次创建元素时交给绑定。 */
  const declaredFields = untrack(
    // 找出需要绑定到节点的字段
    () => domFields.filter(
    // 检查该字段是否有可用的声明
    field => {
    if (field === 'style' && styleSources) return styleSources.length > 0
    if (field === 'htmlProps' && htmlPropSources) return htmlPropSources.length > 0
    return field in props
  }))
  /** 初次渲染时只检查有没有传 as，首次显示时才读标签名。 */
  const hasDeclaredTag = untrack(() => 'as' in props)
  /**
   * 首次显示才读取标签、创建元素，并接入初始化时已声明的字段。
   * @returns 已绑定的元素，指定 wrapOutside 时返回外层节点
   * @example
   * createAndBindElement() // 第一次显示时接入声明和子内容
   */
  function createAndBindElement() {
    /** 未指定 as 的元素使用默认 div。 */
    const tag = (hasDeclaredTag && untrack(() => val(props.as))) || 'div'
    const element = createDodeElement(
      domMap[tag as PivSupportedElementTag] as CreatePivElement<Tag>,
      props,
      // 上层交给当前根元素的声明到此为止。
      Boolean(inheritedAndLocalProps),
      declaredFields,
      styleSources,
      htmlPropSources,
    )
    for (const declaration of inheritedDeclarations) declaration.receiveElement?.(element)
    const wrap = untrack(() => 'wrapOutside' in props && val(props.wrapOutside))
    if (!wrap) return element
    // 宿主已经接收根声明，包裹层拥有自己的样式和原生属性。
    return createComponent(ElementDeclarationsContext, {
      value: [],
      get children() { return wrap(element) },
    })
  }

  if (!untrack(() => 'if' in props)) return untrack(createAndBindElement)
  /** 元素绑定随组件退出，显隐切换时保留。 */
  const owner = getOwner()
  /** 首次显示创建的元素供后续显示复用。 */
  let element: JSX.Element
  /**
   * 首次显示时创建并绑定元素。隐藏后再显示，沿用原来的作用域。
   * @returns 首次创建或再次显示的同一个元素
   */
  const getOrCreateElement = () => (element ??= runWithOwner(owner, createAndBindElement))
  return <>{val(props.if) ? getOrCreateElement() : null}</>
}

/** 字段绑定顺序先完成原生状态，再交付引用，最后插入子内容。 */
const domFields = [
  'id',
  'class',
  'style',
  'on',
  'htmlProps',
  'domRef',
  'children',
] as const
// 这四种模板沿原契约不消费 children，标签固定后无需重复判断。
const ignoredChildrenTags = ['input', 'textarea', 'img', 'iframe']

/**
 * 创建裸元素，接回管理层声明并完成字段、引用和子内容的初始化。
 * @param createElement - 按标签创建节点
 * @param props - 当前节点声明
 * @param hasInheritedDeclarations - 是否继承了上层声明
 * @param declaredFields - 需要绑定的字段
 * @param styleSources - 样式来源
 * @param htmlPropSources - 原生属性来源
 * @returns 初始化后的真实元素
 * @example
 * createDodeElement(createElement, props, hasInheritedDeclarations, declaredFields, styleSources, htmlPropSources) // 节点创建后已绑定初始字段
 */
function createDodeElement<Tag extends PivTag>(
  createElement: CreatePivElement<Tag>,
  props: DodeProps<Tag>,
  hasInheritedDeclarations: boolean,
  declaredFields: (typeof domFields)[number][],
  styleSources?: (ElementDeclarations | DodeProps<Tag>)[],
  htmlPropSources?: (ElementDeclarations | DodeProps<Tag>)[],
): HTMLElement {
  const element = createElement()
  for (const field of declaredFields) {
    switch (field) {
      case 'id':
        consumeId(element, () => props.id)
        break
      case 'class':
        consumeClassName(element, () => props.class)
        break
      case 'style':
        // 展开各层样式来源
        consumeStyle(element, () =>
          styleSources
            ? styleSources.flatMap(source => toArray(val(source.style)))
            : props.style,
        )
        break
      case 'on':
        bindDodeEvents(element, props)
        break
      case 'htmlProps':
        // 汇总各层 HTML 属性
        consumeHTMLProps<Tag>(element, () =>
          htmlPropSources
            ? htmlPropSources.flatMap(source => toArray(val(source.htmlProps)))
            : props.htmlProps,
        )
        break
      case 'domRef':
        consumeDomRefs(element, () => val(props.domRef))
        break
      case 'children':
        bindDodeChildren(element, props, hasInheritedDeclarations)
        break
    }
  }
  return element
}

/**
 * 挂载子树并在卸载时清空，已经交付到当前元素的根声明不再传给子树。
 * @param element - 接收子内容的宿主
 * @param props - 提供内容与转换规则的声明
 * @param hasInheritedDeclarations - 宿主是否消费了上层根声明
 * @example
 * bindDodeChildren(element, props, true) // 隔离本层已消费的根声明
 */
function bindDodeChildren<Tag extends PivTag>(
  element: HTMLElement,
  props: DodeProps<Tag>,
  hasInheritedDeclarations: boolean,
) {
  if (ignoredChildrenTags.includes(element.localName)) return
  /**
   * 读取子内容，先按需转换，再整理成可渲染的值。
   * @returns 交给当前元素渲染的内容
   */
  const readContent = () => normalizeJSXValue('_transformChild' in props
    ? props._transformChild(val(props.children))
    : val(props.children))
  /** 上层根声明止于这个真实元素。没有根声明时，子内容可直接沿用当前上下文。 */
  const resolved = hasInheritedDeclarations
    ? children(
      // 清空上层节点声明，避免子树重复消费
      () =>
        createComponent(ElementDeclarationsContext, {
          value: [],
          get children() {
            return readContent()
          },
        }),
      )
    : children(readContent)
  onCleanup(() => element.replaceChildren())
  // 在子项作用域绑定后读取组内来源，单项变化时保留相邻节点。
  insert(element, () => normalizeJSXChildren(resolved()))
}

/**
 * 按事件声明的身份管理绑定，避免无关属性更新重置一次性监听。
 * @param element - 接收事件的元素
 * @param props - 包含动态事件声明的输入
 * @example
 * bindDodeEvents(element, props) // 仅替换发生变化的监听声明
 */
function bindDodeEvents<Tag extends PivTag>(element: HTMLElement, props: DodeProps<Tag>) {
  mapArray(
    () => toEventListenersList(val(props.on)),
    // 监听声明变化并更新事件绑定
    declaration => {
      createRenderEffect(
        declaration,
        // 注册当前声明。替换或卸载时报告解绑异常，继续释放其他资源。
        eventDeclaration => {
          const stop = consumeEventListeners(element, eventDeclaration)
          return () => {
            try {
              stop()
            } catch (error) {
              globalThis.reportError(error)
            }
          }
        },
      )
      return declaration
    },
  )
}
