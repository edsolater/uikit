/**
 * Token 创建参数的统一入口。
 *
 * 将基础内容和变量配置归一，状态只在构造时参与值组合。
 *
 * 后续定义处理不再识别原始调用形式。
 */
import { assert, isString } from '@edsolater/fnkit'
import type { JSSValue } from '../content'
import { allocateVariableName } from '../custom-property-names'
import type { TokenData, TokenInput, TokenOptions } from './core'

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
   * 匿名定义在构造时分配内部名称。
   */
  readonly name: string
  /**
   * 继承后仍未指定地址或显式选择 '<scan-target-path>' 时，在各消费地址发布定义值。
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
 * @param prefixName - 生成器提供的可选前缀
 * @returns 归一后的基础值和变量配置
 * @example
 * parseTokenArgs('8px', 'gap') // 名称为 gap，基础值为 8px
 */
export function parseTokenArgs<T extends TokenData>(
  input: T,
  options?: string | TokenOptions<T>,
  prefixName?: string,
): TokenConfig<T> {
  const config = isString(options) ? { name: options } : (options ?? {})
  assert(!('when' in config), 'Token 状态请写在 options.state 中，不能使用 when。')
  // 整数键会被对象重排，匿名名称也要保留 State 的书写顺序。
  const entity = config.name ?? allocateVariableName({ prefixName: prefixName ? undefined : 't' })
  return {
    name: prefixName ? `${prefixName}-${entity}` : entity,
    default: input,
    address: config.address,
    registration: config.registration,
    onFirstScan: config.onFirstScan,
    onScan: config.onScan,
    compileWaveIndex: config.compileWaveIndex ?? 0,
  }
}
