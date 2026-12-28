/**
 * Rule 配置、CSS 编译与宿主提交的公共入口。
 *
 * 公开现役样式能力及其类型契约。
 *
 * 组件可以从这里导入样式工具，不用逐个查找实现文件。
 */
export * from './key'
export * from './key-registry'
export * from './condition'
export {
  stateCondition,
  type StateCondition,
  type StateConditionInput,
} from './state-condition'
export * from './operations'
export * from './rule'
export * from './content'
export { atom } from './atom'
export {
  token, isToken, tokenBaseContent, conditionToken, declareTokenStyles, createNewTokenGenerator,
  cssTokenName, createTokenStyleReader,
  type Token, type TokenData, type TokenStateRule, type TokenStateInput, type TokenAddress,
  type TokenOptions, type TokenDefaultInput, type TokenConfig,
} from './token'
export { compileCSS, cssRoot } from './css-root'
export { compileRules } from './compiler'
export * from './css-function'
export * from './pieces/token-factory/animation'
export { joinTokens } from './pieces/token-factory/list'
export { shadowValue } from './pieces/token-factory/shadow'
export { transitionValue } from './pieces/token-factory/transition'
export * from './modification'
export * from './pieces/functions/calc'
export * from './pieces/functions/factories/nearest'
export * from './pieces/functions/space'
export * from './pieces/functions/oklch'
export * from './pieces/functions/color'
export * from './pieces/mixins/base/size'
export * from './pieces/mixins/base/space'
export * from './pieces/mixins/base/boundary'
export * from './pieces/mixins/base/paint'
export * from './pieces/mixins/base/material'
export * from './pieces/mixins/base/elevation'
export * from './pieces/mixins/base/contentLayout'
export * from './pieces/mixins/base/contentText'
export { frostedAcrylicTokens, type FrostedAcrylicOptions } from './pieces/mixins/surface-material/frostedAcrylic'
export * from './pieces/mixins/effects/clickable'
export * from './pieces/mixins/effects/shrinkableText'
export * from './pieces/conditions'
export { surfaceColor, contentColor, lineStrength, lineColor } from './pieces/tokens/color'
export { paper, ink, neutral, paperColor, inkColor, neutralColor } from './pieces/tokens/color'
export { brand, brandColor } from './pieces/tokens/color'
export { surfaceStrength, highlightColor } from './pieces/tokens/color'
export { good, bad, warn, info, goodColor, badColor, warnColor, infoColor } from './pieces/tokens/color'
export * from './pieces/functions/color-mix'
export { interactiveColorStates } from './pieces/tokens/color'
export * from './pieces/tokens/context'
export * from './pieces/tokens/space'
export * from './pieces/tokens/size'
export * from './pieces/tokens/custom-unit'
export * from './pieces/tokens/radius'
export * from './pieces/tokens/boundary'
export * from './pieces/tokens/font'
export { focusOffset, focusOutline } from './pieces/tokens/focus'
export * from './pieces/tokens/shadow'
export * from './pieces/tokens/motion'
export * from './pieces/tokens/opacity'
export {
  brandColorTheme,
  accentColorTheme,
  goodColorTheme,
  badColorTheme,
  warnColorTheme,
  infoColorTheme,
  canvasColorTheme,
  surfaceColorTheme,
  contentColorTheme,
  boundaryColorTheme,
  inkColorTheme,
} from './pieces/tokens/color'
export {
  brandColorEmphasis,
  accentColorEmphasis,
  goodColorEmphasis,
  badColorEmphasis,
  warnColorEmphasis,
  infoColorEmphasis,
  actionColor,
  linkColor,
  canvasColor,
  surfaceColorEmphasis,
  contentColorEmphasis,
  boundaryColorEmphasis,
} from './pieces/tokens/color'
export type * from './compiler'
export { key, type JSSKeyDefinition, type JSSKeyObject } from './key-definition'
