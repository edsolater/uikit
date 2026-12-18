/**
 * 这个文件负责把 Piv 的 style 声明消费到真实 DOM inline style。
 * 它不负责 class、普通 HTML props、事件或 plugin 解析。
 * 字符串 style 会先转成字段对象，再和对象 style 按字段合并并订阅。
 */
import {
  createRenderEffect,
  onCleanup,
  type JSX,
  val,
  type MayArraySource,
  type Source,
} from '@/foundation'
import { mapArray } from '@/foundation'
import { createMemo } from '@/foundation'
import { isString, isTruthy, toArray, unionKeys } from '@edsolater/fnkit'

type StyleValueAtom = string | number | null | undefined
type StyleRecord = {
  [Key in keyof JSX.CSSProperties]?: Source<
    JSX.CSSProperties[Key] | null | undefined
  >
}
type StyleAtom = string | StyleRecord
type ParsedStyleRecord = Record<string, Source<StyleValueAtom>>

/** 一份完整 style 声明；外层 Source 可以整体替换 style 对象或对象列表。 */
export type StyleList = MayArraySource<StyleAtom>

/**
 * 消费整合后的 style 声明，按 CSS 字段选择最终值并维护 DOM inline style。
 * @param element - 接收样式的元素
 * @param readStyleList - 读取各层样式
 * @example
 * consumeStyle(element, readStyleList) // 样式变化时更新元素
 */
export function consumeStyle(
  element: HTMLElement,
  readStyleList: () => StyleList | undefined,
) {
  const styleRecord = createMemo(
  // 按声明顺序合并当前样式
  () => {
    const styles = toArray(val(readStyleList()))
      .map(style => val(style))
      .filter(isTruthy)
    return mergeStyleRecords(styles)
  })

  // 字段作用域拥有退出清理；值更新只覆盖当前声明，首次写入仍在 domRef 前完成。
  mapArray(
    () => Object.keys(styleRecord()),
    // 跟踪单个样式字段，退出时移除
    key => {
      onCleanup(() => element.style.removeProperty(key))
      createRenderEffect(
        () => val(styleRecord()[key]),
        styleValue => setStyleProperty(element, key, styleValue),
      )
      return key
    },
  )
}

/**
 * 所有 style 来源先归一成对象字段，再按字段合并，从后往前取第一个不是 undefined 的值。
 * @param styles - 按覆盖顺序排列的样式
 * @returns 每个字段最终生效的样式
 * @example
 * mergeStyleRecords([{ color: 'red' }, { color: 'blue' }]) // 后一层的蓝色生效
 */
function mergeStyleRecords(styles: StyleAtom[]): ParsedStyleRecord {
  const styleRecords = styles.map(style => parseStyleRecord(style))
  /** 每个字段只选择一次最终来源，不先展开包含重复键的中间数组。 */
  const styleKeys = unionKeys(styleRecords)
  const styleRecord: ParsedStyleRecord = {}

  for (const key of styleKeys) {
    for (let index = styleRecords.length - 1; index >= 0; index--) {
      const value = styleRecords[index][key]
      if (value === undefined) continue
      styleRecord[key] = value
      break
    }
  }

  return styleRecord
}

/**
 * 字符串 style 交给浏览器 CSSStyleDeclaration 解析，再转回字段对象。
 * @param style - 要解析的样式文本
 * @returns 按字段展开的样式
 * @example
 * parseStyleRecord('color: red') // 得到按字段保存的颜色声明
 */
function parseStyleRecord(style: StyleAtom): ParsedStyleRecord {
  if (!isString(style)) {
    return style as ParsedStyleRecord
  }

  const element = document.createElement('div')
  element.style.cssText = style

  const styleRecord: ParsedStyleRecord = {}
  for (const key of element.style) {
    styleRecord[key] = element.style.getPropertyValue(key)
  }
  return styleRecord
}

/**
 * 单个 CSS 字段的空值语义是移除该字段。
 * @param element - 目标元素
 * @param key - CSS 属性名
 * @param value - 新样式值，空值表示移除
 */
function setStyleProperty(
  element: HTMLElement,
  key: string,
  value: StyleValueAtom,
) {
  if (value == null || value === '') {
    element.style.removeProperty(key)
    return
  }

  element.style.setProperty(key, String(value))
}
