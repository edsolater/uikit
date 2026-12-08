/**
 * ComponentIdentityMarker 结构查看激活器的使用示例。
 *
 * 提供可手动开启、关闭的组件身份与用途标注。
 *
 * 帮助使用者检查真实页面组合，同时保持默认界面不变。
 */
import {
  Button,
  Card,
  Flex,
  Heading,
  ComponentIdentityMarkerStructureViewTrigger,
  Text,
  kit,
  kitPropDefinition,
  type KitProps,
} from '../../../..'
import { createState } from '@/foundation'

/**
 * 显示可操作的计数卡片；查看模式关闭后继续保留当前计数。
 */
export const StructureViewExample = kit<KitProps, { props: object }, typeof kitPropDefinition>(
  {
    name: 'StructureViewExample',
    componentDescription: '查看可操作卡片的组件结构',
    propDefinition: kitPropDefinition,
  },
  () => {
    const count = createState(0)
    return (
      <Flex $col>
        <Heading level={2}>
          ComponentIdentityMarkerStructureViewTrigger · 组件结构查看
        </Heading>
        <Text>点击右下角开关检查组件边界，再关闭查看以继续操作。</Text>
        <Card label="记录本次操作次数">
          <Flex>
            <Text>{`已操作 ${count} 次`}</Text>
            <Button
              onClick={() => {
                count.set(previous => previous + 1)
              }}
            >
              增加一次
            </Button>
          </Flex>
        </Card>
        <ComponentIdentityMarkerStructureViewTrigger />
      </Flex>
    )
  },
)
