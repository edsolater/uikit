import { createState, val, type Source } from '@/foundation'
import { createInactivePlugin, type PluginCoreContext } from '../../tools/createInactivePlugin'

/** 数字偏移按像素解释，字符串保留 CSS 单位、简写及计算式。 */
type Offset = Source<string | number | undefined>

export interface PositionOptions {
  inset?: Offset
  insetInline?: Offset
  insetBlock?: Offset
  insetInlineStart?: Offset
  insetInlineEnd?: Offset
  insetBlockStart?: Offset
  insetBlockEnd?: Offset
  top?: Offset
  right?: Offset
  bottom?: Offset
  left?: Offset
  zIndex?: Source<number | string | undefined>
}

function offset(value: Offset) {
  return typeof value === 'object' ? createState(() => offsetValue(val(value))) : offsetValue(value)
}

function offsetValue(value: string | number | undefined) {
  return typeof value === 'number' ? `${value}px` : value
}

/** 定位方式和脱流身份同时交给现有宿主，父布局无需读取计算样式。 */
function positioning(position: 'absolute' | 'fixed') {
  return createInactivePlugin({
    name: position,
    pluginCore({ addProps, pluginOptions: options }: PluginCoreContext<PositionOptions>) {
      addProps({
        htmlProps: { 'data-plugin': { mergable: position } },
        style: {
          'position': position,
          'inset': offset(options.inset),
          'inset-inline': offset(options.insetInline),
          'inset-block': offset(options.insetBlock),
          'inset-inline-start': offset(options.insetInlineStart),
          'inset-inline-end': offset(options.insetInlineEnd),
          'inset-block-start': offset(options.insetBlockStart),
          'inset-block-end': offset(options.insetBlockEnd),
          'top': offset(options.top),
          'right': offset(options.right),
          'bottom': offset(options.bottom),
          'left': offset(options.left),
          'z-index': options.zIndex,
        },
      })
      return {}
    },
  })
}

export const absolute = positioning('absolute')
export const fixed = positioning('fixed')
