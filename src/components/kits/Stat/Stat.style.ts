/** 外层承担保留高度，内层始终按内容排版，独立测量换行与子块外边距。 */
import { rules, size, contentLayout, token, atom, createJSSContent } from '@/style-system'
import { componentName } from './Stat.prop'

/** 当前信息单元的已知内容高度，未测量时为零。 */
const contentHeight = token('0px', { name: 'stat-content-height', address: `.${componentName}` })
/** 当前信息单元按内容收放时为 1，默认保留历史高度。 */
const fitContent = token(0, { name: 'fitContent', address: `.${componentName}` })
const reservedHeight = createJSSContent(resolve => `max(1lh, ${resolve(contentHeight)})`, [contentHeight])

rules(`.${componentName}`, size({ minHeight: atom(reservedHeight, { fitContent: 'auto' }) }))
rules('.StatContent', [contentLayout({ display: 'flow-root' }), { 'align-self': 'start' }])
