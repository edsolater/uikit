/** 显式采用基础主题，内容组件继续拥有自己的外观。 */
import { BasicUikitTheme } from '../BasicUikitTheme'
import { Card } from '../../Card/Card'
import { Heading } from '../../Heading/Heading'
import { Text } from '../../Text/Text'
import { ComponentIdentityMarker } from '../../../tools/ComponentIdentityMarker/ComponentIdentityMarker'

/** 示例只呈现主题采用方式，不把继承祖先主题的区域冒充无主题对照。 */
export function ThemeBoundaryExample() {
  return (
    <ComponentIdentityMarker
      componentName="ThemeBoundaryExample"
      componentDescription="展示基础主题的显式采用"
    >
      <BasicUikitTheme label="阅读区域主题">
        <Card>
          <Heading level={2}>本周阅读</Heading>
          <Text p>这一片内容显式采用默认字体、行高与主题颜色。</Text>
          <Text p>卡片与标题继续使用各自的样式，主题没有替它们添加外框或动效。</Text>
        </Card>
      </BasicUikitTheme>
    </ComponentIdentityMarker>
  )
}
