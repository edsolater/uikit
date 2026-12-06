/** 比较默认状态灯与项目自定义的服务状态灯。 */
import { createState, val } from '@/foundation'
import { Button, Flow, StatusLight, Text, type StatusLightAppearance } from '../../..'

const projectColors = {
  starting: '#c67b22',
  ready: { color: '#147d66', glow: true },
} satisfies Record<string, StatusLightAppearance>

/** 切换就绪状态，显示文字、颜色和光晕怎样一起变化。 */
export function ServiceStatusExample() {
  const ready = createState(false)

  return (
    <Flow $col>
      <Flow>
        <StatusLight status />
        <Text inline>中转已连接</Text>
      </Flow>
      <Flow>
        <StatusLight status={false} />
        <Text inline>备用中转未连接</Text>
      </Flow>
      <Flow>
        <StatusLight status={val(ready) ? 'ready' : 'starting'} statusColor={projectColors} />
        <Text inline>{val(ready) ? '项目已就绪' : '项目正在启动'}</Text>
        <Button
          onClick={() => {
            ready.set(value => !value)
          }}
        >
          切换项目状态
        </Button>
      </Flow>
    </Flow>
  )
}
