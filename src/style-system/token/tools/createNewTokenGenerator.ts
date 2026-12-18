/** 为 Token 名称补充前缀，并统一管理定义地址。 */
import {
  token,
  createTokenDefinition,
  type Token,
  type TokenAddress,
  type TokenData,
  type TokenOptions,
} from '../core'
import type { TokenDefaultInput } from '../args-parser'

/** 调用处只配置值及状态等内容，名称和地址由生成器管理。 */
type ManagedTokenOptions<T extends TokenData> = TokenOptions<T> & {
  name?: never
  address?: never
}

/** 保留 Token 创建与泛型推导，同时禁止指定 CSS 名称和定义地址。 */
interface ManagedTokenGenerator {
  /**
   * 沿用原 Token 的配置并替换默认值。
   * @param input - 提供原配置的 Token
   * @param options - 用 default 指定新值，名称和地址由生成器决定
   * @returns 新建的 Token
   */
  <T extends TokenData, U extends TokenData>(
    input: Token<T>,
    options: ManagedTokenOptions<U> & { default: U },
  ): Token<U>
  /**
   * 用已有 Token 作为默认值。
   * @param input - 作为默认值的 Token
   * @param options - 设置状态等选项，名称和地址由生成器决定
   * @returns 新建的 Token
   */
  <T extends TokenData>(
    input: Token<T>,
    options?: ManagedTokenOptions<Token<T>>,
  ): Token<Token<T>>
  /**
   * 创建数值 Token。
   * @param input - 初始数值
   * @param options - 设置状态等选项，名称和地址由生成器决定
   * @returns 新建的 Token
   */
  (input: number, options?: ManagedTokenOptions<number>): Token<number>
  /**
   * 创建文本 Token。
   * @param input - 初始文本
   * @param options - 设置状态等选项，名称和地址由生成器决定
   * @returns 新建的 Token
   */
  (input: string, options?: ManagedTokenOptions<string>): Token<string>
  /**
   * 为样式内容创建 Token。
   * @param input - 初始内容
   * @param options - 设置状态等选项，名称和地址由生成器决定
   * @returns 新建的 Token
   */
  <T extends TokenData>(
    input: T & TokenDefaultInput<T>,
    options?: ManagedTokenOptions<T>,
  ): Token<T>
}

/**
 * 创建统一定义地址的 Token 生成器；名称由语义前缀和自动分配的唯一标识组成。
 * 未配置地址时随消费位置发布，不继承来源地址。
 * @param config - 名称前缀和可选定义地址
 * @returns 生成同类 Token 的函数
 * @example
 * const spacing = createNewTokenGenerator({ prefixName: 'space' })
 * spacing('8px') // 名称以 space- 开头
 */
export function createNewTokenGenerator(config: {
  /** 为每个生成结果提供可辨认用途的名称前缀。 */
  prefixName: string
  address?: TokenAddress
}): ManagedTokenGenerator {
  const { prefixName, address } = config
  return ((
    input: Parameters<typeof token>[0],
    options?: ManagedTokenOptions<TokenData> & { default?: TokenData },
  ) =>
    createTokenDefinition<TokenData>(
      input,
      { ...options, address, _warnIfMissTokenName: false },
      prefixName,
    )) as ManagedTokenGenerator
}
