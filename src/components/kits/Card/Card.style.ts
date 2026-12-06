/**
 * Card 的默认块排版。
 *
 * 内部结构按内容职责组合 Content、Flex 或 Grid。
 *
 * 复用Board材质，不重复定义背景、padding或边界。
 */
import { componentName } from './Card.prop'
import { rules } from '@/style-system'

rules(`.${componentName}`, { 'display': 'flow-root' })
