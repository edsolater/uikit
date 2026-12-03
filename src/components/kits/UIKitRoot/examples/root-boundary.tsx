/** 以公共应用根接入样式与上下文，业务内容保持独立。 */
import { UIKitRoot } from '../UIKitRoot'
import { Card } from '../../Card/Card'
import { Heading } from '../../Heading/Heading'
import { Text } from '../../Text/Text'
import { ComponentIdentityMarker } from '../../../tools/ComponentIdentityMarker/ComponentIdentityMarker'

/** 组件目录中的独立应用示例，不要求外部准备样式宿主。 */
export function RootBoundaryExample() {
  return (
    <ComponentIdentityMarker
      componentName="RootBoundaryExample"
      componentDescription="展示 UIKit 应用根接入"
    >
      <UIKitRoot label="阅读应用根">
        <Card>
          <Heading level={2}>本周阅读</Heading>
          <Text p>应用根统一接入上下文、基础样式与默认主题。</Text>
          <Text p>卡片与标题继续使用各自的样式，主题没有替它们添加外框或动效。</Text>
        </Card>
      </UIKitRoot>
    </ComponentIdentityMarker>
  )
}
