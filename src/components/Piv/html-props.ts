/**
 * Piv 普通 HTML 字段的声明入口。
 *
 * 汇集当前各层声明的字段名，为每个字段建立自己的 DOM 绑定。class、style、事件等由专用入口接管。
 *
 * 更换声明可以增删字段。沿用同一份记录且字段名不变时，改一个字段的值只唤起该字段的绑定。
 */
import { type JSX, val, type MayArraySource } from '@/foundation'
import { mapArray } from '@/foundation'
import { createMemo } from '@/foundation'
import { isTruthy, toArray, unionKeys } from '@edsolater/fnkit'
import type { PivHTMLElement, PivTag } from './domMap'
import { consumeHTMLProp, type HTMLPropAtom, type HTMLPropPrimitive } from './html-prop-binding'

/** 已有专用 Piv prop 的字段禁止从 htmlProps 重复进入 DOM。 */
type ReservedHTMLPropKey =
  | 'id'
  | 'class'
  | 'className'
  | 'style'
  | 'children'
  | 'domRef'
  | `on${string}`
  | `on:${string}`

/** 当前标签可通过普通 HTML 声明写入的已知字段。 */
type KnownHTMLPropKey<Tag extends PivTag> = Exclude<
  keyof JSX.IntrinsicElements[Tag],
  keyof JSX.IntrinsicAttributes | ReservedHTMLPropKey
>

/** 一份原生字段声明，按标签约束已知属性，并保留自定义字段与专用入口边界。 */
export type HTMLPropsRecord<Tag extends PivTag = 'div'> = {
  [Key in KnownHTMLPropKey<Tag>]?: HTMLPropAtom<JSX.IntrinsicElements[Tag][Key]>
} & {
  [key: `attr:${string}`]: HTMLPropAtom<HTMLPropPrimitive> | undefined
  [key: `prop:${string}`]: HTMLPropAtom<HTMLPropPrimitive> | undefined
  [key: string]: HTMLPropAtom<unknown> | undefined
} & {
  [Key in ReservedHTMLPropKey]?: never
}

/** 一份完整 HTML props 声明；外层 Source 可以整体替换记录或记录列表。 */
export type HTMLPropsList<Tag extends PivTag = 'div'> = MayArraySource<HTMLPropsRecord<Tag>>

/**
 * 将动态声明列表接到元素。字段保留时沿用已有绑定，字段退出时释放其作用域。
 * @param element - 绑定目标
 * @param readHTMLPropsList - 读取最新的原生声明列表
 * @example
 * consumeHTMLProps(element, readHTMLPropsList) // 列表中移除字段时恢复原值
 */
export function consumeHTMLProps<Tag extends PivTag>(
  element: PivHTMLElement<Tag>,
  readHTMLPropsList: () => HTMLPropsList<Tag> | undefined,
) {
  /**
   * 取得按声明顺序排列的当前记录。单字段绑定可以在整份来源替换后读取新记录。
   */
  const activeProps = createMemo(
  // 展开属性列表，字段留到绑定时再读
  () => {
    /** 只展开声明列表和各层记录，记录中的字段由各自绑定按需读取。 */
    const htmlPropsList = toArray(val(readHTMLPropsList()))
      .map(htmlProps => val(htmlProps))
      .filter(isTruthy)
    return htmlPropsList
  })

  // 这里只观察字段名。若为筛选空值而读取 getter，改一个值也会唤起整组字段。
  mapArray(
    () => unionKeys(activeProps(), { mustnot: isReservedHTMLPropKey }),
    // 为每个生效字段建立绑定
    key => {
      consumeHTMLProp(element, key, activeProps)
      return key
    },
  )
}

/**
 * 识别已有专用入口的字段，避免同一 DOM 状态被两处同时写入。
 * @param key - 待检查的原生字段名
 * @returns 由专门入口处理时为 true
 * @example
 * isReservedHTMLPropKey('id') // true
 */
function isReservedHTMLPropKey(key: string) {
  return (
    key === 'id' ||
    key === 'class' ||
    key === 'className' ||
    key === 'style' ||
    key === 'children' ||
    key === 'domRef' ||
    key.startsWith('on:') ||
    (key.startsWith('on') && key.length > 2)
  )
}
