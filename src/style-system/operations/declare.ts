/**
 * CSS 声明的配对入口。
 *
 * 把属性或 Token 和值配成一条声明。给 Token 显式传入 undefined 时，保留这条没有基础值的声明。
 *
 * 变量声明使用 Token 的 CSS 名称。
 */
import { isArray, assert, hasProperty } from '@edsolater/fnkit'
import { isJSSKey, resolveJSSKey, type JSSKey } from '../key'
import { isToken, type Token } from '../token/core'
import type { JSSValuable } from '../content'
import { cssCustomProperty, cssPreparation } from '../token/css'
import { declareCSSProperty, isCSSDeclaration } from '../token/declare'

/** 一条目标与内容配对，未定义内容不输出 CSS。 */
export type Declaration<C = JSSValuable> = [key: JSSKey, content: C]

/**
 * 识别二元声明，不解析或输出目标的内容。
 * @param input - 候选声明
 * @returns 是否符合属性和值的二元结构
 */
export const isCSSPair = (
  input: unknown,
): input is Readonly<Declaration<unknown>> =>
  isArray(input) && input.length === 2 && isJSSKey(input[0])

/**
 * 声明 Token 的基础或替换值；普通属性解析名称后配对，现成声明与修改保留语义。
 * Token 省略内容时采用自身基础；显式 undefined 保留无基础声明。
 * @param target - 要赋值的目标
 * @param content - 基础值或替换内容
 * @param key - 指定声明的属性名
 * @returns 生成的样式声明
 *
 * @remarks
 * 直接重声明 Token 前，先确认哪些引用会受影响。
 * 环境值的提供方声明（Context Token）是 rules Token 目标声明的正常用法。
 * 普通属性直接交给 rules；Token 正常取值在 default、state、address 中定义。
 * 重声明 Token 可能改变其状态基础和其他引用，由调用方承担作用域及层叠后果。
 */
export function declare(target: Token, content?: JSSValuable): Declaration
export function declare<C = JSSValuable>(
  key: JSSKey,
  content: C,
): Declaration<C>
// 将样式键和输入组装成一条声明
export function declare(
  key: JSSKey,
  ...contents: unknown[]
): Declaration<unknown> {
  assert(isJSSKey(key), 'declare 需要有效属性或 Token。')
  key = resolveJSSKey(key)
  if (contents[0] === 'omit') return [key, 'omit']
  if (isToken(key)) {
    const target = cssCustomProperty(key)
    const content = contents.length ? contents[0] : target.content
    if (
      (isCSSDeclaration(content) && content.variable === target) ||
      (hasProperty(content, 'kind', kind => kind === 'css-modification') &&
        cssPreparation(content))
    )
      return [key, content]
    const declaration = declareCSSProperty(target, content as JSSValuable)
    return [key, declaration[1]]
  }
  return [key, contents[0]]
}
