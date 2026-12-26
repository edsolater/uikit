/** 选中的标签通过强调色和字重表达当前位置。 */
import {
  rules,
  space,
  paint,
  contentText,
  clickable,
  accentColorTheme,
  stateCondition,
  atom,
} from '@/style-system'

const isSelected = stateCondition('&[aria-selected="true"]')
const isDisabled = stateCondition('&[aria-disabled="true"]')

rules('.Tab', [
  space({ padding: 1 }),
  paint({ fg: atom('inherit', { [isSelected]: accentColorTheme }) }),
  contentText({
    fontWeight: atom('normal', { [isSelected]: 600 }),
    whiteSpace: 'nowrap',
  }),
  clickable({
    cursor: atom('pointer', { [isDisabled]: 'not-allowed' }),
    opacity: atom(1, { [isDisabled]: 0.4 }),
  }),
  { 'flex-shrink': 0 },
])
