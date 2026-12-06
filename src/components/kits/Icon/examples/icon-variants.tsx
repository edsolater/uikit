/** 在文字旁比较三种图形，并展示设置图标的两种画法。 */
import { Flow, Icon, Text, Title, navigationLink, settings, soundWave } from '@/components'

export function IconVariantsExample() {
  return (
    <Flow $col>
      <Title><Icon shape={settings} /> 项目设置</Title>
      <Flow $gap="compact">
        <Icon shape={navigationLink} />
        <Text>打开项目</Text>
      </Flow>
      <Flow $gap="compact">
        <Icon shape={settings} />
        <Text>设置（轮廓）</Text>
      </Flow>
      <Flow $gap="compact">
        <Icon shape={settings} filled />
        <Text>设置（填充）</Text>
      </Flow>
      <Flow $gap="compact">
        <Icon shape={soundWave} />
        <Text>音频</Text>
      </Flow>
    </Flow>
  )
}
