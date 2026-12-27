/**
 * Token 领域的公开入口。
 *
 * 汇集统一定义、创建及参数契约。
 *
 * 让调用方从同一处取得样式值模型。
 */
export { token, isToken, tokenBaseContent } from './core'
export { conditionToken } from './conditionToken'
export { declareTokenStyles, type TokenStyleValue } from './scope'
export type {
  Token,
  TokenData,
  TokenStateRule,
  TokenStateInput,
  TokenAddress,
  TokenOptions,
} from './core'
export type { TokenDefaultInput, TokenConfig } from './args-parser'
export { createNewTokenGenerator } from './tools/createNewTokenGenerator'
export { atom } from './value-state'
export { cssTokenName } from './css'
export { declareToken, tokenConsumers, isCSSDefinitionControl } from './declare'
export { modifyToken } from './modify'
export { prepareTokenContent } from './compilation'
export { cssRegistrationDeclarations } from './registration'
export { createTokenStyleReader } from './style-value-scope'

// 直接使用 Token 入口也需要内置条件，先完成构造器的初始化。
import '../pieces/tokens/context'
