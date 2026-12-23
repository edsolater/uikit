/**
 * 可独立修改的 CSS 变量定义。
 *
 * 保存规范化基础内容及其协议方法，供样式引用和编译消费。
 *
 * 让变量身份和其基础值各自独立。
 */
import {
  isBoolean,
  isString,
  isObject,
  isObjectLike,
} from '@edsolater/fnkit'
import {
  isJSSContent,
  createJSSContent,
  contentDataToCSSString,
  contentDependencies,
  type JSSCompileContext,
  type JSSValue,
  type JSSContentProtocol,
  type JSSContentContext,
  type JSSContentResolver,
  type JSSValuable as TokenInput,
} from '../content'
import type { ConditionInput } from '../condition'
import type { ASTController } from '../compiler/contracts'
import type { Rules } from '../rule'
import {
  parseTokenArgs,
  type TokenConfig,
  type TokenDefaultInput,
} from './args-parser'
import type { StateCondition, StateConditionInput } from '../state-condition'
import { cssTokenName } from './css'
import { writeTokenValue, type TokenStyleValue } from './scope'
import { allocateVariableName } from '../custom-property-names'

/** Token 领域内部的声明与状态输入，公共入口使用 JSSValuable。 */
export type { TokenInput }

/** 创建时可直接传入的原始数据、表达式或内容生产器。 */
export type TokenData = TokenInput | boolean | null | object

/**
 * 状态固定值或根据所属定义的基础内容产生结果的规则。
 * @param base - 所属定义的基础内容
 * @returns 当前状态下的值
 */
export type TokenStateRule = TokenInput | ((base: TokenInput) => TokenInput)

/** 参数入口归一后的内部状态表；定义状态使用 TokenStateInput 对象或条目。 */
export type TokenState = Map<StateCondition, TokenStateRule>

/** 状态对象、条件条目及其任意层级的可迭代组合。 */
export type TokenStateInput =
  | Record<string, TokenStateRule>
  | readonly [StateConditionInput, TokenStateRule]
  | Iterable<TokenStateInput>

/** 显式固定的声明地址；未指定时由各个使用位置提供。 */
export type TokenAddress = Exclude<ConditionInput, undefined>

/** Token 基础配置及特殊内容的编译、输出协议。 */
export interface TokenOptions<T extends TokenData = TokenData> {
  /**
   * 可选的语义名称；匿名定义使用稳定的自动名称。
   * 引用已有 Token 不继承其名称，前缀仍补充在自身名称之前。
   */
  name?: string
  state?: TokenStateInput
  /**
   * 指定时在固定地址发布；否则在各消费地址发布默认值和状态。
   * 全局共享须显式指定 root。
   */
  address?: TokenAddress
  registration?: {
    syntax: string
    inherits: boolean
    /** 独立的 CSS 注册初值，不从 default 推导。 */
    initialValue?: TokenInput
  }
  /**
   * 首次扫描时提供编译规则。
   * @param context - 本次编译的上下文
   * @returns 需要加入的规则，可省略
   */
  onFirstScan?: (context: JSSContentContext) => Rules | void
  /** 每次编译器实际访问该 Token 时通知。 */
  onScan?: JSSContentProtocol['onScan']
  compileWaveIndex?: number
  /**
   * 特殊定义的对象生命周期；通过 AST 操作生效，不消费返回值。
   * @param context - 当前编译上下文
   * @param ast - 用于改写输出节点的接口
   */
  onCompile?: (context: JSSCompileContext, ast: ASTController) => void
  /**
   * 特殊数据显式给出子内容；函数读取当前 default。
   * @param content - 当前默认值
   * @returns 输出前要解析的子内容
   */
  dependencies?: unknown[] | ((content: T) => unknown[])
  /**
   * 特殊格式使用已经准备好的子内容输出，保留原始数据。
   * @param content - 原始数据
   * @param resolve - 读取已编译的子内容
   * @returns 生成的 CSS 文本，无法输出时为 undefined
   */
  toCSSString?: (content: T, resolve: JSSContentResolver) => string | undefined
}

/** 基础内容、可选状态及内容协议组成的同一份样式定义。 */
export interface Token<T extends TokenData = TokenData>
  extends
    Omit<JSSContentProtocol, 'compileWaveIndex' | 'onFirstScan' | 'onScan'>,
    TokenConfig<T> {
  /**
   * 在 collectTokenStyles 的同步回调里，覆盖当前实例的 CSS 变量。
   * 接受 CSS 标量或样式材料，undefined 清除该覆盖；材料由实例作用域编译。
   * 不修改共享定义。
   * @param value - 本次实例覆盖值，传 undefined 撤销覆盖
   */
  set(value: TokenStyleValue | JSSValue): void
  /**
   * 输出 CSS 变量引用。
   * @param resolve - 读取已编译的子内容
   * @returns CSS 变量引用
   */
  toCSSString(resolve?: JSSContentResolver): string | undefined
}

/** Token 及其定义处使用的基础内容。 */
const baseOutputs = new WeakMap<object, () => TokenInput>()

/**
 * 创建样式 Token。传入已有 Token 时，默认沿用地址、合并状态，名称另取。
 * @param input - 原始样式值或已有 Token
 * @param options - 指定名称或覆盖配置
 * @returns 新建的 Token
 */
export function token<T extends TokenData, U extends TokenData>(
  input: Token<T>,
  options: TokenOptions<U> & { default: U },
): Token<U>
export function token<T extends TokenData>(
  input: Token<T>,
  options?: string | TokenOptions<Token<T>>,
): Token<Token<T>>
export function token(
  input: number,
  options?: string | TokenOptions<number>,
): Token<number>
export function token(
  input: string,
  options?: string | TokenOptions<string>,
): Token<string>
export function token<T extends TokenData>(
  input: T & TokenDefaultInput<T>,
  options?: string | TokenOptions<T>,
): Token<T>
export function token<T extends TokenData>(
  input: TokenData,
  options?: string | (TokenOptions<T> & { default?: T }),
): Token<T> {
  return createTokenDefinition<T>(input, options)
}

/**
 * 统一创建 Token 定义，生成器只在此提供额外名称前缀。
 * @param input - 基础内容或来源 Token
 * @param options - 名称和状态等配置
 * @param prefixName - 加在指定名称或自动编号前的文字
 * @returns 带当前配置的 Token
 */
export function createTokenDefinition<T extends TokenData>(
  input: TokenData,
  options?: string | (TokenOptions<T> & { default?: T }),
  prefixName?: string,
): Token<T> {
  return isToken(input)
    ? tokenFrom<T>(input, options, prefixName)
    : createToken(input as T, options, prefixName)
}

/**
 * 创建实际 Token 对象，基础内容始终按原始数据保存。
 * @param input - 初始样式内容
 * @param options - 名称、状态和输出方式
 * @param prefixName - 加在指定名称或自动编号前的文字
 * @returns 保存原始输入的 Token
 * @example
 * createToken('8px', 'gap') // 创建基础值为 8px 的样式值
 */
function createToken<T extends TokenData>(
  input: T,
  options?: string | TokenOptions<T>,
  prefixName?: string,
): Token<T> {
  const protocol = isString(options) ? { name: options } : options
  const entityName =
    protocol?.name ??
    (prefixName !== undefined ? allocateVariableName() : undefined)
  const name =
    entityName === undefined
      ? undefined
      : [prefixName, entityName].filter(part => part !== undefined).join('-')
  const self: Token<T> = {
    ...parseTokenArgs<T>(input, protocol),
    name,
    onCompile: protocol?.onCompile,
    // 在 collectTokenStyles 的同步回调里记录当前实例的覆盖值，其他实例仍用各自的值
    set(value) {
      writeTokenValue(self, value)
    },
    toCSSString() {
      return `var(${cssTokenName(self)})`
    },
  }

  const { dependencies, toCSSString: format } = protocol ?? {}
  const custom = format !== undefined || dependencies !== undefined
  /** 结构化基础首次使用时创建的格式内容，后续始终读取当前 default。 */
  let formatted: JSSValue | undefined
  // 读取最新默认值。结构化数据或自定义格式由内容对象输出，例如把时长写成 200ms。
  baseOutputs.set(self, () => {
    const value = self.default
    if (
      custom ||
      value === null ||
      isBoolean(value) ||
      (isObject(value) && !isJSSContent(value))
    ) {
      return (formatted ??= createJSSContent(
        format
          ? resolve => format(self.default, child => contentDataToCSSString(child, resolve))
          : resolve => contentDataToCSSString(self.default, resolve),
        typeof dependencies === 'function'
          ? () => dependencies(self.default)
          : dependencies ?? (() => contentDependencies(self.default)),
      ))
    }
    return value as TokenInput
  })
  return self
}

/**
 * 用已有 Token 创建新值。默认沿用地址，合并新旧状态，不继承名称。
 * @param source - 已有样式值
 * @param options - 要覆盖的配置和补充状态
 * @param prefixName - 加在指定名称或自动编号前的文字
 * @returns 合并状态后的新 Token
 * @example
 * tokenFrom(source, options, prefixName) // 保留来源中未覆盖的状态
 */
function tokenFrom<T extends TokenData>(
  source: Token,
  options?: string | (TokenOptions<T> & { default?: T }),
  prefixName?: string,
): Token<T> {
  const additional = isString(options) ? { name: options } : options
  const definition = {
    default: source,
    address: source.address,
    state: source.state,
    registration: source.registration,
    onFirstScan: source.onFirstScan,
    onScan: source.onScan,
    compileWaveIndex: source.compileWaveIndex,
    onCompile: source.onCompile,
    ...additional,
  }
  const state = additional?.state
  if (state !== undefined) definition.state = [source.state ?? {}, state]
  return createToken(definition.default as T, definition, prefixName)
}

/**
 * 判断是否通过 token 创建，不读取内容或执行函数。
 * @param input - 待检查的值
 * @returns 创建时已登记的 Token 返回 true
 */
export const isToken = (input: unknown): input is Token =>
  isObjectLike(input) && baseOutputs.has(input)

/**
 * 提供定义基础的实际 CSS 内容，保留特殊格式与依赖而不读取自身变量引用。
 * @param input - 要提取基础内容的 Token
 * @returns 定义处使用的基础内容
 */
export const tokenBaseContent = (input: Token): TokenInput => baseOutputs.get(input)!()
