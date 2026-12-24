/** 选中的标签通过强调色和字重表达当前位置。 */
import { accentColorTheme, baseSpace, rules, stateCondition, token } from '@/style-system'

const isSelected = stateCondition('&[aria-selected="true"]')
const isDisabled = stateCondition('&[aria-disabled="true"]')

rules('.Tab', {
  'flex-shrink': 0,
  'padding': baseSpace,
  'white-space': 'nowrap',
  'color': token('inherit', { name: 'tab-color', state: { [isSelected]: accentColorTheme } }),
  'font-weight': token('normal', { name: 'tab-weight', state: { [isSelected]: 600 } }),
  'cursor': token('pointer', { name: 'tab-cursor', state: { [isDisabled]: 'not-allowed' } }),
  'opacity': token(1, { name: 'tab-opacity', state: { [isDisabled]: 0.4 } }),
})
