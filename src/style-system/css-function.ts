/**
 * CSS 函数定义主体。
 *
 * 保存函数签名与定义体，并构造依赖该主体的调用 Token。
 *
 * 定义只在调用被消费时进入编译，调用本身只组织实参与输出。
 */
import { type JSSContent, type JSSContentProtocol } from './content'
import { functionDefinition } from './condition'
import type { Rules } from './rule'
import { token, type Token, type TokenInput } from './token/core'

/** 可调用的定义主体；对象身份用于共享依赖，CSS 名称由签名决定。 */
export interface CSSFunction extends JSSContentProtocol {
  /**
   * 创建对 CSS 函数的调用。
   * @param args - 依次传给 CSS 函数的值
   * @returns 按需带入函数定义的 Token
   */
  (...args: TokenInput[]): Token
  /** 此主体保存的完整定义，只在编译消费时提供。 */
  onFirstScan: NonNullable<JSSContent['onFirstScan']>
}

/**
 * 定义 CSS 函数；每次调用返回依赖同一主体的 Token，按需提供完整函数体。
 * @example
 * const double = cssFunction('--double(--n <number>)', [
 *   [[], 'result', 'calc(var(--n) * 2)'],
 * ])
 * double(3) // 消费时提供 @function 定义，并输出 --double(3)。
 * @param signature - CSS 函数签名
 * @param body - 各次调用共享的函数体
 * @returns 可生成函数调用 Token 的入口
 */
export function cssFunction(signature: string, body: Rules): CSSFunction {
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
