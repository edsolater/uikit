/** 选中的标签通过强调色和字重表达当前位置。 */
import { accentColorTheme, baseSpace, rules, stateCondition, token } from '@/style-system'

const selected = stateCondition('&[aria-selected="true"]')
const disabled = stateCondition('&[aria-disabled="true"]')

rules('.Tab', {
  'flex-shrink': 0,
  'padding': baseSpace,
  'white-space': 'nowrap',
  'color': token('inherit', { name: 'tab-color', state: [[selected, accentColorTheme]] }),
  'font-weight': token('normal', { name: 'tab-weight', state: [[selected, 600]] }),
  'cursor': token('pointer', { name: 'tab-cursor', state: [[disabled, 'not-allowed']] }),
  'opacity': token(1, { name: 'tab-opacity', state: [[disabled, 0.4]] }),
})
