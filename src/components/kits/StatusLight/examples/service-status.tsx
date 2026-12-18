/** 比较默认状态灯与项目自定义的服务状态灯。 */
import { createState, val } from '@/foundation'
import { Button, Flex, StatusLight, Text, kit, type KitProps, type StatusLightAppearance } from '../../..'

const projectColors = {
  starting: '#c67b22',
  ready: { color: '#147d66', glow: true },
} satisfies Record<string, StatusLightAppearance>

/** 切换就绪状态，显示文字、颜色和光晕怎样一起变化。 */
export const ServiceStatusExample = kit<KitProps>(
  {
    name: 'ServiceStatusExample',
    componentDescription: '比较服务状态灯亮灭及光晕',
  },
  // 切换就绪状态，展示指示灯变化
  () => {
    const ready = createState(false)

    return (
      <Flex $col>
        <Flex>
          <StatusLight status />
          <Text inline>中转已连接</Text>
        </Flex>
        <Flex>
          <StatusLight status={false} />
          <Text inline>备用中转未连接</Text>
        </Flex>
        <Flex>
          <StatusLight status={val(ready) ? 'ready' : 'starting'} statusColor={projectColors} />
          <Text inline>{val(ready) ? '项目已就绪' : '项目正在启动'}</Text>
          <Button
            onClick={() => {
              ready.set(value => !value)
            }}
          >
            切换项目状态
          </Button>
        </Flex>
      </Flex>
    )
  },
)
