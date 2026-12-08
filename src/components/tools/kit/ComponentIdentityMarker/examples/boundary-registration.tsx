/**
 * 透明组件身份边界示例。
 *
 * 为一组内容登记共同身份与用途，并提供手动查看入口。
 *
 * 让使用者观察边界标注而不增加页面布局节点。
 */
import {
  Card,
  Flex,
  Heading,
  ComponentIdentityMarkerStructureViewTrigger,
  Text,
  kit,
  kitPropDefinition,
  type KitProps,
} from '../../../..'

const ReadingSummary = kit<KitProps, { props: object }, typeof kitPropDefinition>(
  {
    name: 'ReadingSummary',
    componentDescription: '汇总阅读信息',
    propDefinition: kitPropDefinition,
  },
  () => (
    <Card>
      <Flex $col>
        <Heading level={3}>阅读摘要</Heading>
        <Text>已阅读 3 章，剩余 2 章。</Text>
      </Flex>
    </Card>
  ),
)

/**
 * 呈现带自定义组件身份的信息组，查看开关初始关闭。
 */
export const BoundaryRegistrationExample = kit<KitProps, { props: object }, typeof kitPropDefinition>(
  {
    name: 'BoundaryRegistrationExample',
    componentDescription: '展示组件的透明身份边界',
    propDefinition: kitPropDefinition,
  },
  () => (
    <Flex $col>
      <Heading level={2}>Kit · 透明身份边界</Heading>
      <Text>
        点击右下角“打开组件定位框”可看到阅读摘要的共同边界；关闭后恢复正常内容。
      </Text>
      <ReadingSummary label="概括本次阅读进度" />
      <ComponentIdentityMarkerStructureViewTrigger />
    </Flex>
  ),
)
