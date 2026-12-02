/**
 * Loop 是响应式重复内容组件。
 *
 * 按列表来源维护条目子树和索引，将重复内容的具体表达交给调用方。
 *
 * 条目身份由列表维护，具体内容与行为由调用方决定。
 */
import { Block } from '../Block/Block'
import { kit, type KitComponent } from '../../tools/kit'
import { mapArray, createEffect, createState } from '@/foundation'

import {
  componentName,
  loopPropDefinition,
  type LoopProps,
  type LoopController,
  type LoopComponent,
} from './Loop.prop'

/**
 * 创建列表实例，内容工厂在条目作用域消费原始条目。
 */
const loopComponent: KitComponent<{
  props: LoopProps<unknown>
  controller: LoopController<unknown>
}> = kit(
  {
    name: componentName,
    componentDescription: '排列重复内容',
    propDefinition: loopPropDefinition,
  },
  (props, { name }) => {
    /** 已挂载的列表容器，提供原生视图过渡入口。 */
    const container = createState<HTMLDivElement | undefined>(undefined, { ownedWrite: true })
    const innerState = createState<unknown[]>([])

    createEffect(
      [props.each, container],
      ([items, element]) => {
        if (!element) return
        /** 本次列表提交对应的原生过渡，重跑或卸载时结束动画。 */
        const transition = element.startViewTransition(() => {
          // 这里才会有 viewTransition 的动画，所以外部数据也要在这里提交。
          innerState.set(items)
        })
        // 捕获失败或跳过只取消动画，列表提交仍由 updateCallbackDone 独立报告错误。
        void transition.ready.catch(() => {})
        return () => transition.skipTransition()
      },
    )

    const mapped = mapArray(innerState.accessor, props.children, {
      fallback: () => props.fallback,
    })

    return (
      <Block shadowProps={props} class={name} domRef={element => {
        container.set(element)
        return () => container.set(undefined)
      }}>
        {mapped()}
      </Block>
    )
  },
)

/**
 * 公开列表入口，保留每次调用的条目、内容工厂与 ref 类型。
 * 集合只暴露共同字段；FNKit 可变数组快照的泛型结构不能直接表达这项收窄。
 */
export const Loop: LoopComponent = loopComponent as unknown as LoopComponent
