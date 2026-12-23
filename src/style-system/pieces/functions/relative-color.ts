/**
 * 相对 OKLCH 颜色及通道调整的构造。
 *
 * 解释来源描述，保留实际消费时读取的颜色、通道和变量配置。
 *
 * 让颜色入口与 OKLCH 入口共用同一套相对颜色规则。
 */
import { isFunction, isObject, isString } from '@edsolater/fnkit'
import { createJSSContent, isJSSContent, type Expression, type JSSValue } from '../../content'
import { token, type Token, type TokenOptions } from '../../token/core'

/**
 * 固定通道内容或根据当前通道表达式计算的变化。
 * @param currentExpression - 当前通道表达式
 * @returns 修改后的通道内容
 */
export type OKLCHChannelChange =
  JSSValue | ((currentExpression: Expression) => JSSValue)

/** 相对颜色的通道变化；未指定的通道及透明度保留来源。 */
export interface OKLCHChanges {
  lightness?: OKLCHChannelChange
  chroma?: OKLCHChannelChange
  hue?: OKLCHChannelChange
  alpha?: OKLCHChannelChange
}

/** 来源颜色与相对通道规则。 */
export interface ColorDescription extends OKLCHChanges {
  base: JSSValue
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
 */
export function colorFromDescription(
  description: ColorDescription,
  options?: string | TokenOptions<ColorDescription>,
): Expression | Token<ColorDescription> {
  if (options === undefined) {
    const produce = () => relativeColor(description.base, prepareChannels(description))
    return createJSSContent(resolve => resolve(produce), [produce])
  }

  /** 编译每个消费位置时读取变量当前的描述。 */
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
 */
export function relativeColor(base: JSSValue, channels: JSSValue): Expression {
  return createJSSContent(resolve => {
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
export function oklchChannels(changes: OKLCHChanges): Expression {
  const produce = () => prepareChannels(changes)
  return createJSSContent(resolve => resolve(produce), [produce])
}

/**
 * 当前通道回调与输出共享一份依赖，内容对象沿内容协议消费。
 * @param changes - 通道替换值或计算函数
 * @returns 供依赖收集和输出共用的通道
 */
function prepareChannels(changes: OKLCHChanges): Expression {
  const inputs = Object.entries({
    l: changes.lightness,
    c: changes.chroma,
    h: changes.hue,
    alpha: changes.alpha,
  }).map(([symbol, change]) =>
    change === undefined
      ? symbol
      : !isJSSContent(change) && isFunction(change)
        ? change(createJSSContent(() => symbol))
        : change,
  )
  return createJSSContent(resolve => {
    const values = inputs.map(resolve)
    if (values.includes(undefined)) return undefined
    const [lightness, chroma, hue, alpha] = values
    return `${lightness} ${chroma} ${hue} / ${alpha}`
  }, inputs)
}
