/** 消费元素引用声明，并随声明和元素退出释放资源。 */
import { createRenderEffect, mapArray, val, type Source } from '@/foundation'
import { isFunction, toArray, type MayArray } from '@edsolater/fnkit'
import type { PivHTMLElement, PivTag } from './domMap'
import type { RefReceiver } from '@/capabilities/createRef'

export type PivDomRef<Tag extends PivTag = 'div'> = MayArray<
  Source<RefReceiver<PivHTMLElement<Tag>> | undefined>
>

/**
 * 把元素交给各个引用回调，引用退出时执行清理。
 * @param element - 绑定的真实节点
 * @param readRefList - 读取当前引用列表
 * @example
 * consumeDomRefs(element, () => receive) // receive 收到元素
 */
export function consumeDomRefs<Tag extends PivTag>(
  element: PivHTMLElement<Tag>,
  readRefList: () => PivDomRef<Tag>,
) {
  mapArray(
    () => toArray(readRefList()).map(receiver => val(receiver)).filter(isFunction),
    // 将节点交给当前 ref 接收者
    ref => {
      createRenderEffect(
        () => ref,
        receiver => receiver(element),
      )
      return ref
    },
  )
}
