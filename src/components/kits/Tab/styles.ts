/** 选中的标签通过强调色和字重表达当前位置。 */
import {
  rules,
  space,
  paint,
  contentText,
  clickable,
  accentColorTheme,
  token,
  atom,
} from '@/style-system'

/** 当前标签对应已选面板时为 1，其他标签为 0。 */
const tabSelected = token(0, { name: 'tabSelected', address: '.Tab' })

rules('.Tab', [
  space({ padding: 1 }),
  paint({ fg: atom('inherit', { tabSelected: accentColorTheme }) }),
  contentText({
    fontWeight: atom('normal', { tabSelected: 600 }),
    whiteSpace: 'nowrap',
  }),
  clickable({
    opacity: atom(1, { disabled: 0.4 }),
  }),
  { 'flex-shrink': 0 },
])
