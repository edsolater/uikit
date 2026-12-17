/**
 * Loop 是响应式重复内容组件。
 *
 * 按列表来源维护条目子树和索引，将重复内容的具体表达交给调用方。
 *
 * 条目身份由列表维护，具体内容与行为由调用方决定。
 */
import { Piv } from '../../Piv/Piv'
import { kit, type KitComponentContext } from '../../tools/kit'
import { mapArray, createEffect, createState, val } from '@/foundation'

import {
  componentName,
  type LoopProps,
} from './Loop.prop'

/**
 * 创建列表实例，内容工厂在条目作用域消费原始条目。
 */
export const Loop = kit(
  {
    name: componentName,
    componentDescription: '排列重复内容',
    controllerChildren: false,
    readonlyProps: ['children'] satisfies (keyof LoopProps<unknown>)[],
  },
  <Item,>(props: LoopProps<Item>, { name }: KitComponentContext) => {
    /** 已挂载的列表容器，提供原生视图过渡入口。 */
    const container = createState<HTMLDivElement | undefined>(undefined, { ownedWrite: true })
    const innerState = createState<Item[]>([])

    createEffect(
      [props.each, container],
      ([items, element]) => {
        if (!element) return
        if (items === undefined) throw new TypeError('Loop 缺少 each')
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

    const render = props.children
    const mapped = mapArray(innerState.accessor, (item, index) => <>{val(render)(item, index)}</>, {
      fallback: () => props.fallback,
    })

    return (
      <Piv shadowProps={props} class={name} domRef={element => {
        container.set(element)
        return () => container.set(undefined)
      }}>
        {mapped()}
      </Piv>
    )
  },
)
