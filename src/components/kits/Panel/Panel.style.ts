import { rules, space, contentLayout } from '@/style-system'
import { componentName } from './Panel.prop'

rules(`.${componentName}`, [space({ margin: 1 }), contentLayout({ display: 'flow-root' })])
