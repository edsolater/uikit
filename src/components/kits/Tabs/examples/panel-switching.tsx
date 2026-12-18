/** 通过标签在同一项目的概况与进展之间切换。 */
import { createState } from '@/foundation'
import { Text } from '../../Text/Text'
import { Tabs } from '../Tabs'

const sections = [
  { value: 'overview', label: '概况' },
  { value: 'progress', label: '进展' },
  { value: 'history', label: '历史', disabled: true },
] as const

type Section = typeof sections[number]['value']

const details: Record<Section, string> = {
  overview: '本周安排了三项交付。',
  progress: '已完成两项，剩余一项正在验证。',
  history: '暂无历史记录。',
}

/**
 * 切换标签并展示对应面板。
 * @returns 可切换的面板
 */
export function PanelSwitchingExample() {
  const section = createState<Section>('overview')
  return (
    <Tabs label="项目状态" items={sections} value={section} onChange={section.set}>
      {value => <Text>{details[value]}</Text>}
    </Tabs>
  )
}
