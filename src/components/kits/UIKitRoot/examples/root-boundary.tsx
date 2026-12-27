/** 以公共应用根接入样式与上下文，业务内容保持独立。 */
import { Card } from '../../Card/Card'
import { Heading } from '../../Heading/Heading'
import { Text } from '../../Text/Text'
import { kit, type KitProps } from '../../../tools/kit'

/** 展示当前应用根提供的样式和上下文。 */
export const RootBoundaryExample = kit<KitProps>(
  {
    name: 'RootBoundaryExample',
    componentDescription: '展示 UIKit 应用根接入',
  },
  // 展示应用根节点下的内容
  () => (
    <Card>
      <Heading>本周阅读</Heading>
      <Text>应用根统一接入上下文、基础样式与默认主题。</Text>
      <Text>卡片与标题继续使用各自的样式，主题没有替它们添加外框或动效。</Text>
    </Card>
  ),
)
