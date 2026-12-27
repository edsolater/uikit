/**
 * Token 的 CSS 自定义属性边界。
 *
 * 为实际需要声明身份的定义提供名称和 CSS 目标。
 *
 * CSS 形态留在这里，不进入 Token 的创建配置。
 */
import { tokenTarget } from './names'
import type { JSSKeyObject } from '../key-definition'
import {
  tokenBaseContent,
  type Token,
  type TokenAddress,
  type TokenInput,
  type TokenOptions,
} from './core'

/** 已进入 CSS 声明路径的目标材料；定义值取自所属 Token。 */
export interface CSSCustomProperty {
  token: Token
  key: JSSKeyObject
  content: TokenInput
  address?: TokenAddress
  registration?: TokenOptions['registration']
}

const properties = new WeakMap<Token, CSSCustomProperty>()
/**
 * 生成 CSS 自定义属性名。
 * @param target - Token 或它登记的完整名称，分支名不能作为变量目标
 * @returns 在完整名称前加上两个短横线
 */
export function cssTokenName(target: Token | string): string {
  const token = typeof target === 'string' ? tokenTarget(target) : target
  return `--${token.name}`
}

/**
 * 在 CSS 边界取得定义的声明材料，不建立另一份样式值模型。
 * @param token - 对应的样式值
 * @returns 可用于 CSS 声明的变量信息
 * @example
 * cssCustomProperty(token).key // 取得声明所需的变量键
 */
export function cssCustomProperty(token: Token): CSSCustomProperty {
  let target = properties.get(token)
  if (!target) {
    target = {
      token,
      key: {
        toCSSString: () => cssTokenName(token),
        join: values => values.at(-1),
      },
      get content() {
        return tokenBaseContent(token)
      },
      get address() {
        return token.address
      },
      get registration() {
        return token.registration
      },
    }
    properties.set(token, target)
  }
  return target
}
