/**
 * 相对 OKLCH 颜色及通道调整的构造。
 *
 * 解释来源描述，保留实际消费时读取的颜色、通道和变量配置。
 *
 * 让颜色入口与 OKLCH 入口共用同一套相对颜色规则。
 */
import { isFunction, isObject, isString } from '@edsolater/fnkit'
import { createJSSContent, isJSSContent, type JSSValue, type JSSValuable } from '../../content'
import { token, type TokenOptions } from '../../token/core'

/**
 * 固定通道内容或根据当前通道表达式计算的变化。
 * @param currentExpression - 当前通道表达式
 * @returns 修改后的通道内容
 */
export type OKLCHChannelChange =
  JSSValuable | ((currentExpression: JSSValue) => JSSValuable)

/** 相对颜色的通道变化；未指定的通道及透明度保留来源。 */
export interface OKLCHChanges {
  lightness?: OKLCHChannelChange
  chroma?: OKLCHChannelChange
  hue?: OKLCHChannelChange
  alpha?: OKLCHChannelChange
}

/** 来源颜色与相对通道规则。 */
export interface ColorDescription extends OKLCHChanges {
  base: JSSValuable
}

/**
 * 识别相对颜色描述，保留已有样式内容的身份。
 * @param input - 直接值、样式内容或来源描述
 * @returns 是否需要解释为相对颜色描述
 */
export function isColorDescription(input: unknown): input is ColorDescription {
  return isObject(input) && 'base' in input && !isJSSContent(input)
}

/**
 * 从描述生成相对颜色，指定配置时建立可独立修改的变量。
 * @param description - 基础颜色及通道变化
 * @param options - 名称或变量配置
 * @returns 颜色表达式或保存原始描述的变量
 * @example
 * const tint = colorFromDescription({ base: 'red', alpha: 0.4 })
 * compileRules([[['.Tint'], 'color', tint]]) // 包含 color: oklch(from red l c h / 0.4);
 */
export function colorFromDescription(
  description: ColorDescription,
  options?: string | TokenOptions<ColorDescription>,
): JSSValue {
  if (options === undefined) {
    const produce = () => relativeColor(description.base, prepareChannels(description))
    return createJSSContent(resolve => resolve(produce), [produce])
  }

  /**
   * 编译每个消费位置时读取变量当前的描述。
   * @returns 使用当前基础色和通道变化的相对颜色
   */
  const produce = () => relativeColor(result.default.base, prepareChannels(result.default))
  const result = token(description, {
    dependencies: [produce],
    toCSSString: (_, resolve) => resolve(produce),
    ...(isString(options) ? { name: options } : options),
  })
  return result
}

/**
 * 把基础色与完整通道内容连成相对颜色。
 * @param base - 用作参照的颜色
 * @param channels - 完整通道内容
 * @returns 保留基础与通道引用的表达式
 * @example
 * const value = relativeColor('red', 'l c h / 0.4')
 * if (hasJSSContentOutput(value)) value.toCSSString() // 'oklch(from red l c h / 0.4)'
 */
export function relativeColor(base: JSSValuable, channels: JSSValuable): JSSValue {
  return createJSSContent(
    // 将参照色和通道拼成相对颜色。任一部分缺值时省略整条颜色。
    resolve => {
      const color = resolve(base)
      const parts = resolve(channels)
      return color === undefined || parts === undefined
        ? undefined
        : `oklch(from ${color} ${parts})`
    }, [base, channels])
}

/**
 * 把通道调整打包成延迟读取的表达式。
 * @param changes - 各通道的新值或回调，回调接收当前通道表达式
 * @returns 可套用到不同颜色上的通道配置
 */
export function oklchChannels(changes: OKLCHChanges): JSSValue {
  const produce = () => prepareChannels(changes)
  return createJSSContent(resolve => resolve(produce), [produce])
}

/**
 * 按原通道表达式计算各项改动，未指定的通道沿用原值。
 * @param changes - 通道替换值或计算函数
 * @returns 可输出 l c h / alpha 格式的通道表达式
 * @example
 * const channels = prepareChannels({ alpha: 0.4 })
 * if (hasJSSContentOutput(channels)) channels.toCSSString() // 'l c h / 0.4'
 */
function prepareChannels(changes: OKLCHChanges): JSSValue {
  const inputs = Object.entries({
    l: changes.lightness,
    c: changes.chroma,
    h: changes.hue,
    alpha: changes.alpha,
  }).map(
    // 缺省通道沿用原符号，计算回调接收原通道，例如明度 l。
    ([symbol, change]) =>
      change === undefined
        ? symbol
        : !isJSSContent(change) && isFunction(change)
          ? change(createJSSContent(() => symbol))
          : change,
  )
  return createJSSContent(
    // 用斜线分隔透明度。任何通道缺值时省略整组，例如明度回调返回 undefined。
    resolve => {
      const values = inputs.map(resolve)
      if (values.includes(undefined)) return undefined
      const [lightness, chroma, hue, alpha] = values
      return `${lightness} ${chroma} ${hue} / ${alpha}`
    }, inputs)
}
