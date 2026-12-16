import { inFlowItem, rules } from '@/style-system'
import { componentName } from './Container.prop'

/**
 * 独立 Container 由外界分配宽度，后代可用 @container 和 cqi 响应这块空间。
 * 用 :where 降低默认值的权重，让同一节点上的 Flex 和 Grid 按自身布局决定尺寸隔离。
 */
rules(`:where(.${componentName})`, { 'container-type': 'inline-size' })

/**
 * 标题、段落在文档流中用自身外边距表达阅读节奏。作为容器直接排列的子项时，
 * 间距由容器统一决定，清除子项外边距以免与 Flex、Grid 的 gap 叠加。
 * 只管直接子项，保留每一项内部的内容排版。
 */
rules(`:is(#root, :root) .${componentName} > ${inFlowItem}`, { margin: 'unset' })
