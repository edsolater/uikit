/**
 * Token 创建参数的统一入口。
 *
 * 将基础内容与配置归一，状态组合统一展开为条目。
 *
 * 后续定义处理不再识别原始调用形式。
 */
import { assert, isString } from '@edsolater/fnkit'
import type { JSSValue } from '../content'
import type { TokenData, TokenInput, TokenOptions, TokenState } from './core'
import { parseValueState } from '../value-state'

/** 默认内容中的普通函数是生产器，只能返回内容链可消费的输入。 */
export type TokenDefaultInput<T extends TokenData> = T extends JSSValue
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
   * 匿名定义的 name 保持 undefined，消费时分配内部名称。
   */
  name: string | undefined
  state: TokenState | undefined
  /**
   * 显式地址固定发布位置；继承后仍未指定时，在各消费地址发布默认值和状态。
   * 全局共享须显式指定 root。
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
  assert(!('when' in config), 'Token 状态请写在 options.state 中，不能使用 when。')
  return {
    default: input,
    name: config.name,
    state: config.state === undefined ? undefined : parseValueState(config.state, 'Token'),
    address: config.address,
    registration: config.registration,
    onFirstScan: config.onFirstScan,
    onScan: config.onScan,
    compileWaveIndex: config.compileWaveIndex ?? 0,
  }
}
