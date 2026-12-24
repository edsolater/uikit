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
  margin,
  atom,
  rules,
  token,
  stateCondition,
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

const isHint = stateCondition('&[data-tone="hint"]')
const isWarning = stateCondition('&[data-tone="warning"]')
const isResult = stateCondition('&[data-tone="result"]')
const isBlockText = stateCondition(`&:is(p, div).${componentName}`)
const isParagraph = stateCondition('&:is(p)')
const isStructureViewOpen = stateCondition('body:has(.StructureViewOverlay:popover-open) &')

const smallFontSize = '0.8em'

/** 提示文字缩小显示，其他语气继承父级字号。可单独设置当前实例的字号。 */
const textFontSize = token('inherit', {
  name: 'text-font-size',
  state: { [isHint]: smallFontSize },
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
  [contextDisplay, 'inline-block'],
  margin(atom('omit', { [isBlockText]: 1 })),
  {
    'visibility': token('inherit', {
      name: 'text-visibility',
      state: { [isStructureViewOpen]: 'hidden' },
    }),
    'color': token('inherit', {
      name: 'text-color',
      state: {
        [isHint]: colorMix([contentColorTheme, 0.7], [surfaceColorTheme, 0.3]),
        [isWarning]: warnColorTheme,
        [isResult]: contentColorTheme,
      },
    }),
    'font-size': textFontSize,
    'white-space': 'normal',
    'text-wrap': token('inherit', {
      name: 'text-wrap',
      state: { [isParagraph]: 'pretty' },
    }),
    'overflow-wrap': 'anywhere',
  },
])
