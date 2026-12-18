/**
 * Variant 选值到原生描述值的映射。
 *
 * 持续转换选值来源，映射表未指定的值保留原义。
 *
 * 让原生属性表达与组件的业务选值保持分离。
 */
import { source, type Source } from '@/foundation'

/**
 * 按静态映射表持续转换选值来源；未配置的值保持原样，表自身不主动触发更新。
 * @param input - 原选值
 * @param mapping - 静态对应表
 * @returns 按配置转换的动态值
 */
export function mapVariantProps<Candidate extends string>(
  input: Source<Candidate | undefined>,
  mapping: Record<string, string | undefined>,
) {
  return source(input, s =>
    Object.hasOwn(mapping, String(s)) ? mapping[String(s)] : s,
  )
}
