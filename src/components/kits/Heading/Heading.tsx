/**
 * Heading 是界面板块标题和内容定位组件。
 *
 * 按内容结构呈现标题，并将最终文字同步为定位 ID。
 *
 * 让板块层级和导航位置由同一份标题内容表达。
 */
import { Piv } from '../../Piv/Piv'
import { kit, useAncestorNestingLevel } from '../../tools/kit'
import {
  componentName,
  type HeadingProps,
  type HeadingLevel,
  type HeadingTag,
} from './Heading.prop'
import { val, createState, check, onMount, Show, untrack } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { Description } from '../Description/Description'
import { Content } from '../Content/Content'

import './Heading.style'

/**
 * 按 Content 的嵌套层级选择标题级别。
 * @returns 标题级别从 1 到 6。没有上层记录时用 1，超过 6 层也用 6
 */
export function useHeadingLevel(): HeadingLevel {
  return Math.min(useAncestorNestingLevel(Content) ?? 1, 6) as HeadingLevel
}

/**
 * Heading 是界面板块的 H1 至 H6 结构与导航定位节点。
 *
 * 默认沿用最近 Content 的层级，独立使用为一级，最高六级。
 * 显式层级只决定当前标题。
 *
 * 标题和可选说明同属一个单元，单元按层级提供与周边内容的默认距离。
 * 主标题允许组合或动态更新，默认以最终渲染文字作为 id，说明不参与定位身份。
 * 主标题超出可用宽度时单行省略，完整文字仍保留在节点和定位 ID 中；说明不受裁切。
 * 定位框只隐藏文字，保留内容、定位身份、排版与更新；链接行为由调用方的Link负责。
 */
export const Heading = kit<HeadingProps>(
  {
    name: componentName,
  },
  // 按标题层级呈现标题和可选说明
  (props, { name }) => {
    const hasDescription = check(props.description, description =>
      description != null && description !== false && description !== '',
    )
    /** 原生标签与样式共用同一个层级。 */
    const requestedLevel = untrack(() => val(props.level))
    const level = requestedLevel === undefined || requestedLevel === 'auto' ? useHeadingLevel() : requestedLevel

    /** 是否声明存在条件在创建时确定。 */
    const hasCondition = untrack(() => 'if' in props)
    const titleText = createState('')
    const explicitId = props.id
    const titleId = createState(() => val(explicitId) ?? val(titleText))
    const tag = untrack(() => val(props.as) ?? (`h${level}` as const))
    // 包裹整个标题单元，主标题仍接收自身的引用和其他属性。
    const wrapOutside = props.wrapOutside
    return (
      <Piv
        wrapOutside={wrapOutside}
        class="HeadingRegion"
        if={hasCondition ? props.if : true}
        htmlProps={{ 'data-level': level }}
        style={declareTokenStyles({ 'heading-level': level })}
      >
        <Piv<HeadingTag>
          as={tag}
          id={titleId}
          shadowProps={props}
          if={true}
          class={name}
          domRef={element => {
            /**
             * 从真实文字取得定位身份，不预设children的组成或来源类型。
             */
            const syncId = () => {
              titleText.set(element.textContent ?? '')
            }
            const observer = new MutationObserver(syncId)
            observer.observe(element, {
              childList: true,
              subtree: true,
              characterData: true,
            })
            onMount(syncId)
            return () => observer.disconnect()
          }}
        >
          {props.children}
        </Piv>
        <Show when={hasDescription}>
          <Description>{props.description}</Description>
        </Show>
      </Piv>
    )
  },
)

/** 文档流中的内容标题，和界面标题 Heading 共用同一个定义。 */
export const Title = Heading
