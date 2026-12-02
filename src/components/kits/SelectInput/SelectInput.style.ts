/**
 * SelectInput 的搜索触发区、说明标签与候选列表样式。
 *
 * 分别定义输入焦点反馈、标签材料和候选选中状态。
 *
 * 让可搜索选择拥有完整的默认显示，业务只提供查询、候选和选值。
 */
import { componentName } from './SelectInput.prop'
import {
  rules,
  surfaceColorTheme,
  contentColorTheme,
  brandColorTheme,
  baseSpace,
  baseRadius,
  controlSize,
  multiply,
  colorMix,
  oklch,
  createNewTokenGenerator,
  stateCondition,
  token,
} from '@/style-system'
import { joinTokens } from '@/style-system/pieces/token-factory/list'

// 输入框及焦点反馈
const selectInputAddress = ['@layer uikit', `.${componentName}`]
const selectInputToken = createNewTokenGenerator({
  prefixName: 'select-input',
  address: selectInputAddress,
})
const selectInputBorderColor = selectInputToken(
  colorMix([contentColorTheme, 0.18], 'transparent'),
  { state: { focusWithin: brandColorTheme } },
)
const selectInputShadow = selectInputToken('none', {
  state: {
    focusWithin: joinTokens([
      0,
      0,
      0,
      '0.2em',
      colorMix([brandColorTheme, 0.25], 'transparent'),
    ], 'in-sequence'),
  },
})
rules(selectInputAddress, {
  'display': 'flex',
  'align-items': 'center',
  'gap': multiply(baseSpace, 0.35),
  'width': '100%',
  'min-width': 0,
  'min-height': multiply(controlSize, 5 / 6),
  'padding-inline': baseSpace,
  'border-radius': multiply(baseRadius, 2),
  'border': '1px solid',
  'border-color': selectInputBorderColor,
  'box-shadow': selectInputShadow,
  'background-color': colorMix([contentColorTheme, 0.03], surfaceColorTheme),
})
// 输入文字与已选标签
rules(['@layer uikit', '.SelectInput-input'], {
  'field-sizing': 'content',
  'flex': '1 1 0',
  'min-width': 0,
  'max-width': '100%',
  'border': 'none',
  'outline': 'none',
  'background': 'transparent',
  'color': contentColorTheme,
  'padding': '0.5em 0.75em',
})
rules(['@layer uikit', '.SelectInput-tag'], {
  'font-size': '0.75em',
  'font-weight': 'normal',
  'color': colorMix([contentColorTheme, 0.65], 'transparent'),
  'white-space': 'nowrap',
})
// 候选列表与选中状态
rules(['@layer uikit', '.SelectInput-options'], {
  'display': token('none', { name: 'select-input-popup-display', state: [[stateCondition('&:popover-open'), 'flex']] }),
  'flex-direction': 'column',
  'max-height': '50vh',
  'width': 'anchor-size(width)',
  'max-width': 'calc(100vw - 1rem)',
  'overflow': 'hidden',
  'overscroll-behavior': 'contain',
  'border': '1px solid',
  'border-color': colorMix([contentColorTheme, 0.18], 'transparent'),
  'border-radius': baseRadius,
  'background-color': oklch({ base: surfaceColorTheme, alpha: 1 }),
  'color': contentColorTheme,
})
rules(['@layer uikit', '.SelectInput-list'], {
  'min-height': 0,
  'overflow': 'auto',
})
const selectInputOptionAddress = ['@layer uikit', '.SelectInput-option']
const selectInputOptionToken = createNewTokenGenerator({
  prefixName: 'select-input-option',
  address: selectInputOptionAddress,
})
const selectInputOptionBackground = selectInputOptionToken('transparent', {
  state: [
    [
      stateCondition('&[aria-selected="true"]'),
      colorMix([brandColorTheme, 0.12], surfaceColorTheme),
    ],
  ],
})
rules(selectInputOptionAddress, {
  'display': 'block',
  'width': '100%',
  'padding': '0.4em 0.75em',
  'border': 'none',
  'background': selectInputOptionBackground,
  'color': contentColorTheme,
  'text-align': 'left',
  'line-height': 1.4,
  'cursor': 'pointer',
})
rules(['@layer uikit', '.SelectInput-message'], { padding: '0.4em 0.75em' })
