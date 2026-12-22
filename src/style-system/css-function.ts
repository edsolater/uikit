/**
 * CSS 自定义函数的定义与调用。
 *
 * 把每次调用表示为样式 Token。
 *
 * 只有样式用到函数时，才输出一份供各处调用的定义。
 */
import { assert, isArray } from '@edsolater/fnkit'
import { createJSSContent, type JSSContent, type JSSContentProtocol } from './content'
import { functionDefinition } from './condition'
import type { Rules } from './rule'
import { token, type Token, type TokenInput } from './token/core'

/** 多次调用同一个函数时，共用一份 CSS 定义。 */
export interface CSSFunction extends JSSContentProtocol {
  /**
   * 创建对 CSS 函数的调用。
   * @param args - 依次传给 CSS 函数的值
   * @returns 按需带入函数定义的 Token
   */
  (...args: TokenInput[]): Token
  /** 首次编译调用时提供完整的函数定义。 */
  onFirstScan: NonNullable<JSSContent['onFirstScan']>
}

/** 用完整的 CSS 文本定义函数时可指定的选项。 */
interface CSSFunctionOptions {
  /** 模板插值只保留文本，在此列出函数体引用的 Token。 */
  dependencies?: TokenInput[]
}

/**
 * 定义可在样式中调用的 CSS 函数。可以传入完整的 CSS 文本，也可以分别传入签名和函数体。
 * @param source - 一条完整的 `@function` 定义。
 * @param options - 指定函数体引用的 Token。
 * @param signature - 函数签名，省略 `@function` 前缀。
 * @param body - 组成函数体的样式规则。
 * @returns 可在样式中使用的函数。每次调用返回一个 Token。
 * @example
 * const double = cssFunction(`@function --double(--n) {
 *   result: calc(var(--n) * 2);
 * }`)
 * double('4px') // 浏览器计算得到 8px
 */
export function cssFunction(source: string, options?: CSSFunctionOptions): CSSFunction
export function cssFunction(signature: string, body: Rules): CSSFunction
// 将两种写法统一为函数签名和函数体。
export function cssFunction(source: string, options: CSSFunctionOptions | Rules = {}): CSSFunction {
  if (isArray(options)) return defineFunction(source, options)

  // 只拆出外层签名，保留函数体内的嵌套规则、注释和分号。
  const match = source.trim().match(/^@function\s+(--[^\s(]+\s*\([^{]*)\{([\s\S]*)\}$/)
  assert(match, 'cssFunction 需要一条完整的 @function 定义。')
  const [, signature, body] = match
  return defineFunction(signature.trim(), createJSSContent(() => body, options.dependencies))
}

/**
 * 将函数签名和函数体绑定到同一个可调用对象，供多处样式复用。
 * @param signature - 包含函数名和参数的 CSS 签名。
 * @param body - 函数体的样式规则或 CSS 文本及其依赖。
 * @returns 各处样式共用的函数。调用它得到 Token，编译时一并输出函数定义。
 * @example
 * const echo = defineFunction('--echo(--x)', [[[], 'result', 'var(--x)']])
 * echo('2px') // 调用部分输出 --echo(2px)
 */
function defineFunction(signature: string, body: Rules | JSSContent): CSSFunction {
  const name = signature.split('(')[0].trim()
  const definition: Rules = [[[functionDefinition(signature)], undefined, body]]
  const subject: CSSFunction = Object.assign(
    (...args: TokenInput[]) =>
      token(args, {
        dependencies: current => [subject, ...current],
        // 把参数拼成 CSS 函数调用
        toCSSString: (current, resolve) => {
          const parts = current.map(resolve)
          return parts.some(part => part === undefined)
            ? undefined
            : `${name}(${parts.join(', ')})`
        },
      }),
    { onFirstScan: () => definition },
  )
  return subject
}
