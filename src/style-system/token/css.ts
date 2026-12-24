/**
 * Token 的 CSS 自定义属性边界。
 *
 * 为实际需要声明身份的定义提供名称、CSS 目标和内部 AST 操作。
 *
 * CSS 形态与编译操作留在这里，不进入 Token 的创建配置。
 */
import { allocateVariableName } from '../custom-property-names'
import {
  createJSSContent,
  type JSSCompileContext,
  type JSSValue,
} from '../content'
import type { ASTController } from '../compiler/contracts'
import type { JSSKeyObject } from '../key-definition'
import {
  tokenBaseContent,
  type Token,
  type TokenAddress,
  type TokenInput,
  type TokenOptions,
  type TokenState,
} from './core'

/** 已进入 CSS 声明路径的目标材料；状态和基础始终取自所属 Token。 */
export interface CSSCustomProperty {
  token: Token
  key: JSSKeyObject
  content: TokenInput
  address?: TokenAddress
  states: TokenState | undefined
  registration?: TokenOptions['registration']
}

const names = new WeakMap<Token, string>()
const properties = new WeakMap<Token, CSSCustomProperty>()
/** 编译操作按声明共享生产器的读取结果。 */
type CSSPreparation = (
  context: JSSCompileContext,
  controller: ASTController,
  resolveValue: (value: TokenInput) => TokenInput,
) => void
const operations = new WeakMap<object, CSSPreparation>()

/**
 * 取得稳定的内部完整名；缓存的自动实体不改变 Token 的 CSS 身份。
 * @param token - 需要稳定名称的样式值
 * @returns 用于生成变量的完整名称
 */
export function resolveTokenName(token: Token): string {
  if (token.name !== undefined) return token.name
  const name = names.get(token) ?? allocateVariableName()
  names.set(token, name)
  return name
}

/**
 * 生成 CSS 自定义属性名。
 * @param token - 要引用的 Token
 * @returns 在完整名称前加上两个短横线
 */
export function cssTokenName(token: Token): string {
  return `--${resolveTokenName(token)}`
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
      get states() {
        return token.state
      },
      get registration() {
        return token.registration
      },
    }
    properties.set(token, target)
  }
  return target
}

/**
 * 创建由编译准备阶段推进的内部 AST 操作，不使用对象生命周期回调重试。
 * @param prepare - 编译时接收声明上下文和队列控制器
 * @returns 在编译期执行的样式操作
 */
export function cssOperation(prepare: CSSPreparation): JSSValue {
  const operation = createJSSContent(() => undefined)
  operations.set(operation, prepare)
  return operation
}

/**
 * 查找编译 CSS 前要做的准备工作。
 * @param input - 要编译的样式内容
 * @returns 登记的操作，没有准备工作时为 undefined
 */
export const cssPreparation = (input: object) => operations.get(input)
