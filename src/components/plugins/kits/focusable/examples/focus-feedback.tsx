/** 默认焦点、宿主自绘与后代焦点使用同一插件能力。 */
import { focusable } from '../focusable'
import { Piv } from '../../../../Piv/Piv'
import { kit, type KitProps } from '../../../../tools/kit'
import { Card } from '../../../../kits/Card/Card'
import { Flex } from '../../../../kits/Flex/Flex'
import { Heading } from '../../../../kits/Heading/Heading'
import { Text } from '../../../../kits/Text/Text'
import { configPlugin } from '../../../tools/configPlugin'
import './focus-feedback.style'

/** 用真实按钮演示 Tab 和原生焦点，headless 保留示例自己声明的轮廓。 */
export const FocusFeedbackExample = kit<KitProps>(
  {
    name: 'FocusFeedbackExample',
    componentDescription: '比较焦点外观与范围',
  },
  // 对比原生聚焦和仅跟踪状态的用法
  () => {
    const { plugin: focusable_ } = configPlugin(focusable)
    const { plugin: headlessFocusable_ } = configPlugin(focusable, { $headless: true })
    const { plugin: withinFocusable_ } = configPlugin(focusable, { includeChildren: true })
    return (
      <Card class="example-card">
        <Flex $col>
          <Heading>焦点反馈</Heading>
          <Text>按 Tab 查看导航轮廓；鼠标操作不额外画圈，文本编辑仍由浏览器判断。</Text>
          <Piv as="button" class="focusable-example-target" use={focusable_}
            htmlProps={{ type: 'button' }}>默认焦点轮廓</Piv>
          <Piv as="button" class="focusable-example-headless" use={headlessFocusable_}
            htmlProps={{ type: 'button' }}>headless：保留紫色虚线</Piv>
          <Flex use={withinFocusable_} class="focusable-example-group">
            <Text>后代焦点范围</Text>
            <Piv as="button" class="focusable-example-target" htmlProps={{ type: 'button' }}>内部操作一</Piv>
            <Piv as="button" class="focusable-example-target" htmlProps={{ type: 'button' }}>内部操作二</Piv>
          </Flex>
        </Flex>
      </Card>
    )
  },
)
