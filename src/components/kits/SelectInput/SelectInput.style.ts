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
  size,
  space,
  contentLayout,
  boundary,
  paint,
  contentText,
  clickable,
  stateCondition,
  conditionToken,
  token,
  surfaceColorTheme,
  contentColorTheme,
  brandColorTheme,
  baseSpace,
  baseRadius,
  controlSize,
  multiply,
  colorMix,
  oklch,
  atom,
} from '@/style-system'

// 输入框及焦点反馈
rules(['@layer uikit', `.${componentName}`], [
  size({ width: '100%', minWidth: 0, minHeight: multiply(controlSize, 5 / 6) }),
  space({ margin: 0.5, padding: { inline: baseSpace } }),
  contentLayout({ display: 'flex', alignItems: 'center', gap: multiply(baseSpace, 0.35) }),
  boundary({
    border: '1px solid',
    borderColor: atom(colorMix([contentColorTheme, 0.18], 'transparent'), { focusWithin: brandColorTheme }),
    radius: multiply(baseRadius, 2),
  }),
  paint({ bg: colorMix([contentColorTheme, 0.03], surfaceColorTheme) }),
])
// 输入文字与已选标签
rules(
  ['@layer uikit', '.SelectInput-input'],
  [
    size({ minWidth: 0, maxWidth: '100%' }),
    space({ padding: '0.5em 0.75em' }),
    boundary({ border: 'none', outline: { value: 'none' } }),
    paint({ fg: contentColorTheme, bg: 'transparent' }),
    { 'field-sizing': 'content', 'flex': '1 1 0' },
  ],
)
rules(
  ['@layer uikit', '.SelectInput-tag'],
  [
    paint({ fg: colorMix([contentColorTheme, 0.65], 'transparent') }),
    contentText({ fontSize: '0.75em', fontWeight: 'normal', whiteSpace: 'nowrap' }),
  ],
)
/** 候选面板进入原生弹层时为 1，关闭时为 0。 */
const optionsOpen = conditionToken(stateCondition('&:popover-open'), 'optionsOpen')
/** 当前候选项是否为键盘或点击将要提交的选项。 */
const optionSelected = token(0, { name: 'optionSelected', address: '.SelectInput-option' })

// 候选列表与选中状态
rules(
  ['@layer uikit', '.SelectInput-options'],
  [
    size({ width: 'anchor-size(width)', maxWidth: 'calc(100vw - 1rem)', maxHeight: '50vh' }),
    contentLayout({ display: atom('none', { optionsOpen: 'flex' }), flexDirection: 'column' }),
    boundary({
      border: '1px solid',
      borderColor: colorMix([contentColorTheme, 0.18], 'transparent'),
      radius: baseRadius,
    }),
    paint({ fg: contentColorTheme, bg: oklch({ base: surfaceColorTheme, alpha: 1 }) }),
    { 'overflow': 'hidden', 'overscroll-behavior': 'contain' },
  ],
)
rules(['@layer uikit', '.SelectInput-list'], [size({ minHeight: 0 }), { overflow: 'auto' }])
rules(['@layer uikit', '.SelectInput-option'], [
  size({ width: '100%' }),
  space({ padding: '0.4em 0.75em' }),
  boundary({ border: 'none' }),
  paint({
    fg: contentColorTheme,
    bg: atom('transparent', { optionSelected: colorMix([brandColorTheme, 0.12], surfaceColorTheme) }),
  }),
  contentText({ textAlign: 'left' }),
  clickable({ cursor: 'pointer' }),
  { display: 'block' },
])
rules(['@layer uikit', '.SelectInput-message'], space({ padding: '0.4em 0.75em' }))
