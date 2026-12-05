import { baseSpace, multiply, rules } from '@/style-system'
import { componentName } from './Group.prop'

rules(`.${componentName}`, { margin: multiply(baseSpace, 3) })
