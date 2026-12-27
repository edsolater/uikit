/**
 * Text 的文字语气、尺寸与结构查看样式。
 *
 * 按文字输入选择语气和相对字号，结构查看只隐藏文字像素。
 *
 * 使文字继续参与真实排版和内容更新，阅读状态与定位模式共用同一节点。
 */
import { componentName } from './Text.prop'
import { componentName as valueComponentName } from '../Value/Value.prop'
import {
  rules,
  space,
  paint,
  contentText,
  atom,
  token,
  baseMargin,
  contentColorTheme,
  contextDisplay,
  surfaceColorTheme,
  warnColorTheme,
  colorMix,
} from '@/style-system'
import type { StyleConfig } from '../../tools/styleConfig'

/** 文字实例的相对字号配置。 */
export interface TextStyleConfig {
  /** 使用父级字号的 80%。 */
  $small?: boolean
}

/** 文字根的语气。默认 normal，hint、warning 和 result 分别表达提示、警告与结果。 */
const textTone = token('normal', {
  name: 'text-tone',
  address: `:is(.${componentName}, .${valueComponentName})`,
  cases: ['hint', 'warning', 'result'],
})

const smallFontSize = '0.8em'

/** 提示文字缩小显示，其他语气继承父级字号。可单独设置当前实例的字号。 */
const textFontSize = token('inherit', {
  name: 'text-font-size',
  state: { hint: smallFontSize },
})

/** 仅在开启时覆盖当前实例的字号。 */
export const textStyleConfig = {
  // 只缩小当前文本的字号
  $small: value => {
    if (value) textFontSize.set(smallFontSize)
  },
} satisfies StyleConfig<TextStyleConfig>

/** 纯文字和标量读数采用相同的排版、颜色继承和结构查看行为。 */
rules(`:is(.${componentName}, .${valueComponentName})`, [
  paint({
    fg: atom('inherit', {
      hint: colorMix([contentColorTheme, 0.7], [surfaceColorTheme, 0.3]),
      warning: warnColorTheme,
      result: contentColorTheme,
    }),
  }),
  contentText({
    fontSize: textFontSize,
    whiteSpace: 'normal',
    textWrap: 'inherit',
    overflowWrap: 'anywhere',
  }),
  [contextDisplay, 'inline-block'],
  { visibility: atom('inherit', { structureViewOpen: 'hidden' }) },
])
rules(`:is(p, div).${componentName}`, space({ margin: baseMargin }))
rules(`p:is(.${componentName}, .${valueComponentName})`, contentText({ textWrap: 'pretty' }))
