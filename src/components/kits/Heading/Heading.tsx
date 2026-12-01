/**
 * Heading 是界面板块标题和内容定位组件。
 *
 * 按指定层级呈现标题，并将最终文字同步为定位 ID。
 *
 * 让板块层级和导航位置由同一份标题内容表达。
 */
import { Piv } from '../../Piv/Piv'
import { kit, type KitComponent } from '../../tools/kit'
import {
  componentName,
  headingPropDefinition,
  type HeadingProps,
  type HeadingController,
  type HeadingTag,
} from './Heading.prop'
import { onMount, Show, untrack, val } from '@/foundation'
import { Description } from '../Description/Description'

import './Heading.style'

/**
 * Heading 是界面板块的 H1 至 H4 结构与导航定位节点。
 *
 * 四层限制用于保持结构可扫读。更细内容交给Text、列表或表格，不因字号或细节增加标题层级。
 *
 * | 层级 | 职能与例子 | 上／下 margin |
 * | --- | --- | --- |
 * | H1 | 页面主体板块，例如“市场研究” | 4.5rem／2.25rem |
 * | H2 | 主要职责或领域分区，例如“数据准备” | 3rem／1.5rem |
 * | H3 | 可独立讨论的具体议题，例如“有效样本判定” | 2rem／1rem |
 * | H4 | 最小可定位引用子主题，例如“缺失值处理” | 1.5rem／0.75rem |
 *
 * 外层声明间距并绘制板块分隔；主标题承接上下外边距，有说明时由说明承接下外边距。
 * 主标题允许组合或动态更新，最终渲染文字同步为id，说明不参与定位身份。
 * 定位框只隐藏文字，保留内容、定位身份、排版与更新；链接行为由调用方的Link负责。
 */
export const Heading: KitComponent<{
  props: HeadingProps
  controller: HeadingController
}> = kit(
  {
    name: componentName,
    propDefinition: headingPropDefinition,
  },
  (props, { name }) => {
    /** 是否声明存在条件在创建时确定。 */
    const hasCondition = untrack(() => 'if' in props)
    return (
      <Piv class="HeadingRegion" if={hasCondition ? props.if : true} htmlProps={{ 'data-level': props.level }}>
        <Piv<HeadingTag>
          as={`h${props.level}`}
          shadowProps={props}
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
        <Show
          when={val(props.description) != null && val(props.description) !== false && val(props.description) !== ''}
        >
          <Description>{props.description}</Description>
        </Show>
      </Piv>
    )
  },
)
