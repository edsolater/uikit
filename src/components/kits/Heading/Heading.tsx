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
  headingPropDefinition,
  type HeadingProps,
  type HeadingController,
  type HeadingLevel,
  type HeadingTag,
} from './Heading.prop'
import { check, onMount, Show, untrack } from '@/foundation'
import { Description } from '../Description/Description'
import { Content } from '../Content/Content'

import './Heading.style'

/** 共享标题与富标题按同一条 Content 祖先链选择原生层级。 */
export function useHeadingLevel(): HeadingLevel {
  return Math.min(useAncestorNestingLevel(Content) ?? 1, 6) as HeadingLevel
}

/**
 * Heading 是界面板块的 H1 至 H6 结构与导航定位节点。
 *
 * 默认沿用最近 Content 的层级，独立使用为一级，最高六级。
 * 显式层级只决定当前标题。
 *
 * 标题和可选说明同属一个单元，单元与周边内容的距离由所在的 Content、Flex 或 Grid 决定。
 * 主标题允许组合或动态更新，最终渲染文字同步为id，说明不参与定位身份。
 * 主标题超出可用宽度时单行省略，完整文字仍保留在节点和定位 ID 中；说明不受裁切。
 * 定位框只隐藏文字，保留内容、定位身份、排版与更新；链接行为由调用方的Link负责。
 */
export const Heading = kit<HeadingProps, HeadingController, typeof headingPropDefinition>(
  {
    name: componentName,
    propDefinition: headingPropDefinition,
  },
  (props, { name }) => {
    const hasDescription = check(props.description, description =>
      description != null && description !== false && description !== '',
    )
    /** 原生标签与样式共用同一个层级。 */
    const requestedLevel = props.level
    const level = requestedLevel === undefined || requestedLevel === 'auto' ? useHeadingLevel() : requestedLevel

    /** 是否声明存在条件在创建时确定。 */
    const hasCondition = untrack(() => 'if' in props)
    // 链接能力占用现有区域节点，原生标题仍由 Content 层级决定。
    const linkHost = untrack(() => Reflect.get(props, 'as') === 'a')
    return (
      <Piv<HeadingTag | 'a'>
        as={linkHost ? 'a' : undefined}
        shadowProps={linkHost ? props : undefined}
        class="HeadingRegion"
        if={hasCondition ? props.if : true}
        htmlProps={{ 'data-level': level }}
      >
        <Piv<HeadingTag | 'a'>
          as={`h${level}`}
          shadowProps={linkHost ? undefined : props}
          if={true}
          class={name}
          domRef={element => {
            /**
             * 从真实文字取得定位身份，不预设children的组成或来源类型。
             */
            const syncId = () => {
              element.id = element.textContent ?? ''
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
