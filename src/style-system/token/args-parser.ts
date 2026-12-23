/**
 * Token 创建参数的统一入口。
 *
 * 将基础内容与配置归一，状态组合统一展开为条目。
 *
 * 后续定义处理不再识别原始调用形式。
 */
import {
  assert,
  hasProperty,
  isArray,
  isFunction,
  isString,
} from '@edsolater/fnkit'
import { isJSSContent, type JSSContent } from '../content'
import type {
  TokenData,
  TokenInput,
  TokenOptions,
  TokenState,
  TokenStateRule,
  TokenStateInput,
} from './core'
import {
  isStateCondition,
  type StateCondition,
  type StateConditionInput,
} from '../state-condition'
import { resolveStateCondition } from '../state-condition-registry'
import { omit } from '../rule'

/** 默认内容中的普通函数是生产器，只能返回内容链可消费的输入。 */
export type TokenDefaultInput<T extends TokenData> = T extends JSSContent
  ? T
  : T extends Function
    ? T extends () => TokenInput
      ? T
      : never
    : T

/** 统一创建结果；所有可选字段均保留，未指定地址不自动补成 root。 */
export interface TokenConfig<T extends TokenData = TokenData> {
  default: T
  /**
   * 创建完成后的最终名称：可选前缀与名称以连字符连接。
   * 自身显式 name 或生成器的自动标识，不继承来源名称。
   * 普通匿名直接值仍可为 undefined；输出 CSS variable 时另加 --。
   */
  name: string | undefined
  state: TokenState | undefined
  /**
   * 显式地址固定发布位置；继承后仍未指定时，需 CSS variable 的定义
   * 在各 AST 使用地址发布 default 和 state。
   * 不写回对象或锁定首处；全局共享须显式指定 root，直接 CSS value 不受影响。
   */
  address: TokenOptions['address']
  registration: TokenOptions['registration']
  onFirstScan: TokenOptions['onFirstScan']
  onScan: TokenOptions['onScan']
  compileWaveIndex: number
}

/**
 * 归一基础内容及第二参数配置，不执行基础函数或状态规则。
 * @param input - 原始内容
 * @param options - 名称或配置对象
 * @returns 归一后的基础值和状态配置
 * @example
 * parseTokenArgs('8px', 'gap') // 名称为 gap，基础值为 8px
 */
export function parseTokenArgs<T extends TokenData>(
  input: T,
  options?: string | TokenOptions<T>,
): TokenConfig<T> {
  const config = isString(options) ? { name: options } : (options ?? {})
  const states = new Map<string, [StateCondition, TokenStateRule]>()
  if (config.state !== undefined)
    for (const [inputCondition, rule] of stateEntries(config.state)) {
      assert(
        isString(inputCondition) || isStateCondition(inputCondition),
        'Token 状态条件必须是已登记快捷名或 StateCondition。',
      )
      assert(
        rule === undefined ||
          isString(rule) ||
          typeof rule === 'number' ||
          isJSSContent(rule) ||
          isFunction(rule),
        'Token 状态必须是可编译内容或状态回调。',
      )
      const resolved = resolveStateCondition(inputCondition)
      if (rule === omit)
        assert(
          !resolved.header.trimStart().startsWith('@'),
          'Token 的 omit 状态必须使用同一主体的选择器。',
        )
      states.set(resolved.header, [resolved, rule])
    }
  return {
    default: input,
    name: config.name,
    state: config.state === undefined ? undefined : new Map(states.values()),
    address: config.address,
    registration: config.registration,
    onFirstScan: config.onFirstScan,
    onScan: config.onScan,
    compileWaveIndex: config.compileWaveIndex ?? 0,
  }
}

/**
 * 递归展开状态组合，条件与规则的二元组始终作为一个条目保留。
 * @param source - 可能嵌套的状态配置
 * @returns 逐项给出条件和对应规则的迭代器
 * @example
 * Array.from(stateEntries(source)) // 展开为条件与规则的配对
 */
function* stateEntries(
  source: TokenStateInput,
): Generator<readonly [StateConditionInput, TokenStateRule]> {
  if (
    isArray(source) &&
    source.length === 2 &&
    (isString(source[0]) || isStateCondition(source[0]))
  ) {
    yield [source[0], source[1]]
  } else if (hasProperty(source, Symbol.iterator)) {
    for (const child of source as Iterable<TokenStateInput>)
      yield* stateEntries(child)
  } else {
    yield* Object.entries(source)
  }
}
