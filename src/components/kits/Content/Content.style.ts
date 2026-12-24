/**
 * 内容容器裁掉块首尾的外边距，保留普通文档流的相邻间距。
 */
import { rules } from '@/style-system'
import { componentName } from './Content.prop'

const content = `.${componentName}`

rules(content, {
  'display': 'flow-root',
  'margin-trim': 'block',
})
