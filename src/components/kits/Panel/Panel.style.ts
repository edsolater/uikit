import { rules, margin } from '@/style-system'
import { componentName } from './Panel.prop'

rules(`.${componentName}`, [
  { display: 'flow-root' },
  margin(),
])
