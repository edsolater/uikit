/**
 * 颜色值与相对通道描述的统一入口。
 *
 * 保留直接颜色，颜色描述与 OKLCH 共用通道计算和输出。
 */
import type { JSSValue, JSSValuable } from '../../content'
import { token, type Token, type TokenData, type TokenOptions } from '../../token'
import { colorFromDescription, isColorDescription, type ColorDescription } from './relative-color'

/** 直接颜色内容，或根据来源调整通道的颜色描述。 */
export type ColorInput = JSSValuable | ColorDescription

/**
 * 无配置时保留直接颜色或生成颜色表达式。提供名称或变量配置时创建 Token。
 * @param input - 颜色值或已有 Token
 * @param options - 名称或颜色配置
 * @returns 颜色值、表达式或可独立修改的变量
 */
export function color<T extends TokenData, U extends TokenData>(
  input: Token<T>,
  options: TokenOptions<U> & { default: U },
): Token<U>
export function color<T extends TokenData>(
  input: Token<T>,
  options: string | TokenOptions<Token<T>>,
): Token<Token<T>>
export function color<T extends JSSValuable>(input: T, options?: undefined): T
export function color(input: ColorDescription, options?: undefined): JSSValue
export function color(
  input: ColorDescription,
  options: string | TokenOptions<ColorDescription>,
): Token<ColorDescription>
export function color<T extends JSSValuable>(
  input: T,
  options: string | TokenOptions<T>,
): Token<T>
export function color(input: ColorInput, options: string | TokenOptions): Token
export function color(input: ColorInput, options?: string | TokenOptions): JSSValuable
// 颜色描述按 OKLCH 解析，其余值在调用者配置变量时才进入 Token 创建。
export function color(
  input: ColorInput,
  options?: string | TokenOptions<never>,
): JSSValuable {
  const configuration = options as string | TokenOptions | undefined
  if (isColorDescription(input)) return colorFromDescription(input, configuration)
  return configuration === undefined ? input : token(input, configuration)
}
