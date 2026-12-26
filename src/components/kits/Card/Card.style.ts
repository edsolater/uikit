/**
 * Card 的默认块排版。
 *
 * 内部结构按内容职责组合 Content、Flex 或 Grid。
 *
 * 复用 Board 材质，以自身的外边距与相邻信息分隔。
 */
import { componentName } from './Card.prop'
import { rules, space, contentLayout } from '@/style-system'

rules(`.${componentName}`, [space({ margin: 1 }), contentLayout({ display: 'flow-root' })])
