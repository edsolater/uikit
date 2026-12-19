/**
 * 具名 OKLCH 通道的内容组织。
 *
 * 保留普通颜色的原始通道，或连接来源颜色与通道变化。
 *
 * 通道数据供 JS 调整，JSS 依赖供编译输出。
 */
import { isFunction, isObject, isString } from '@edsolater/fnkit'
import { createJSSContent, isJSSContent, type Expression } from '../../content'
import {
  token,
  type Token,
  type TokenInput,
  type TokenOptions,
} from '../../token/core'

/** 普通 OKLCH 颜色通道；透明度省略时为完全不透明。 */
export interface OKLCHChannels {
  lightness: TokenInput
  chroma: TokenInput
  hue: TokenInput
  alpha?: TokenInput
}

/**
 * 固定通道内容或根据当前通道表达式计算的变化。
 * @param currentExpression - 当前通道表达式
 * @returns 修改后的通道内容
 */
export type OKLCHChannelChange =
  TokenInput | ((currentExpression: Expression) => TokenInput)

/** 相对颜色的通道变化；未指定的通道及透明度保留来源。 */
export interface OKLCHChanges {
  lightness?: OKLCHChannelChange
  chroma?: OKLCHChannelChange
  hue?: OKLCHChannelChange
  alpha?: OKLCHChannelChange
}

/** 来源颜色及 OKLCH 通道；数值设值，回调根据当前通道计算。 */
export interface ColorDescription extends OKLCHChanges {
  base: TokenInput
}

type RelativeColorInput =
  ColorDescription | [TokenInput, OKLCHChanges | TokenInput]

/**
 * 创建 OKLCH 颜色，未改动的通道沿用原值。
 *
 * 带 `base` 的对象是来源描述；不带 `base` 的普通通道对象直接定义新颜色。
 * 通道数值或 Token 表示设值，回调表示根据来源通道计算；`current` 是 CSS 表达式，
 * 应使用 `add`、`multiply` 等工具组合，不能当作 JS 数字直接运算。
 * 回调在编译消费时执行；来源和通道中的 Token 参与依赖解析，CSS 变量引用继续响应局部覆盖。
 *
 * 本形式的第二项是 `token` 配置，可传名称字符串或配置对象。
 * 调用只返回 Token，实际颜色声明由 `rules` 等消费者生成。
 * @param description - 相对颜色的描述
 * @param options - 名称或颜色配置
 * @param channels - 各通道的值
 * @param source - 作为参照的颜色
 * @param changes - 要调整的通道
 * @returns 颜色 Token
 *
 * @example
 * const base = 'oklch(0.6 0.12 250 / 0.5)'
 * const fixed = oklch({ base, alpha: 0.14 }) // 透明度设为 0.14
 * const relative = oklch({ base, alpha: current => multiply(current, 0.14) }) // 原透明度乘以 0.14，得到 0.07
 */
export function oklch(
  description: ColorDescription,
  options?: string | TokenOptions<ColorDescription>,
): Token<ColorDescription>

/**
 * 用完整通道创建普通 OKLCH 颜色 Token，无需提供来源颜色。
 *
 * 明度、彩度和色相必填，透明度省略时为 1。通道接受直接值或 Token，
 * 此形式没有来源通道，因此不接收相对调整回调，也没有第二项配置参数。
 *
 * @example
 * const solid = oklch({ lightness: 0.6, chroma: 0.12, hue: 250 }) // 省略透明度，完全不透明
 */
export function oklch(channels: OKLCHChannels): Token<OKLCHChannels>

/**
 * 用「来源、通道变化」两个参数创建相对 OKLCH 颜色 Token。
 *
 * 来源可以是颜色字符串、Token 或延迟提供颜色的函数；通道变化可混用设值和回调，
 * 省略的通道保留来源值。与来源描述形式不同，这里的第二项是通道内容，不是 Token 配置。
 * 也可直接传完整的 `l c h / alpha` 通道文本或输出这份内容的 Token。
 * 来源或显式提供的通道内容未解析时，不输出不完整颜色。
 *
 * @example
 * const translucent = oklch('royalblue', { alpha: 0.6 }) // 只改透明度
 */
export function oklch(
  source: TokenInput,
  changes: OKLCHChanges | TokenInput,
): Token

// 按来源描述或参数形式创建普通与相对颜色 Token
export function oklch(
  source: OKLCHChannels | ColorDescription | TokenInput,
  changes?: OKLCHChanges | TokenInput | TokenOptions<ColorDescription>,
): Token {
  const description =
    isObject(source) && !isJSSContent(source) && 'base' in source
  if (description || arguments.length === 2) {
    const input: RelativeColorInput = description
      ? source
      : [source as TokenInput, changes as OKLCHChanges | TokenInput]
    const options = description
      ? (changes as string | TokenOptions<RelativeColorInput>)
      : undefined
    return relativeColor(input, options)
  }
  return token(source as OKLCHChannels, {
    dependencies: current => Object.values(current),
    // 拼接 OKLCH 颜色的各通道
    toCSSString: ({ lightness, chroma, hue, alpha }, resolve) => {
      const channels = [lightness, chroma, hue].map(resolve)
      const opacity = resolve(alpha)
      if (
        channels.some(channel => channel === undefined) ||
        (alpha !== undefined && opacity === undefined)
      )
        return undefined
      return `oklch(${channels.join(' ')}${opacity === undefined || opacity === '1' ? '' : ` / ${opacity}`})`
    },
  })
}

/**
 * 把通道调整打包成可复用的 Token。
 * @param changes - 各通道的新值或回调，回调接收当前通道表达式
 * @returns 可套用到不同颜色上的通道配置
 */
export function oklchChannels(changes: OKLCHChanges): Token {
  return token(() => prepareChannels(changes))
}

/**
 * 当前通道回调与输出共享一份依赖，内容对象不作为回调执行。
 * @param changes - 通道替换值或计算函数
 * @returns 供依赖收集和输出共用的通道
 * @example
 * prepareChannels(changes) // 通道回调只需准备一次
 */
function prepareChannels(changes: OKLCHChanges): Expression {
  const inputs = Object.entries({
    l: changes.lightness,
    c: changes.chroma,
    h: changes.hue,
    alpha: changes.alpha,
  }).map(
  // 未指定的通道沿用原值，其余按变化规则计算
  ([symbol, change]) =>
    change === undefined
      ? symbol
      : !isJSSContent(change) && isFunction(change)
        ? change(createJSSContent(() => symbol))
        : change,
  )
  return createJSSContent(
  // 全部通道可用时才拼接颜色
  resolve => {
    const values = inputs.map(resolve)
    return values.some(channel => channel === undefined)
      ? undefined
      : `${values[0]} ${values[1]} ${values[2]} / ${values[3]}`
  }, inputs)
}

/**
 * 创建相对颜色，让依赖收集与 CSS 输出读取相同的基础色和通道材料。
 * @param input - 基础色以及各通道的变化
 * @param options - 名称或自定义输出选项
 * @returns 输出相对颜色表达式的 Token
 * @example
 * relativeColor({ base: 'red', alpha: 0.5 }) // 生成半透明红色的 Token
 */
function relativeColor(input: RelativeColorInput, options?: string | TokenOptions<RelativeColorInput>) {
  const result = token(input, {
    // 收集基础颜色和通道依赖
    dependencies: current => [
      readBase(current),
      readChannels(current),
    ],
    // 拼接相对颜色表达式
    toCSSString: (current, resolve) => {
      const base = resolve(readBase(current))
      const channels = resolve(readChannels(current))
      return base === undefined || channels === undefined
        ? undefined
        : `oklch(from ${base} ${channels})`
    },
    ...(isString(options) ? { name: options } : options),
  })
  return result

  function readBase(current: RelativeColorInput) {
    return Array.isArray(current) ? current[0] : current.base
  }

  function readChannels(current: RelativeColorInput): TokenInput {
    const value = Array.isArray(current) ? current[1] : current
    return isObject(value) && !isJSSContent(value) ? produceChannels : value
  }

  /**
   * 读取当前颜色并准备通道。
   * @returns 当前使用的通道参数
   */
  function produceChannels(): Expression {
    const current = result.default
    return prepareChannels(
      (Array.isArray(current) ? current[1] : current) as OKLCHChanges,
    )
  }
}
