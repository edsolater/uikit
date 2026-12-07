/** 默认焦点、宿主自绘与后代焦点使用同一插件能力。 */
import { focusable } from '../focusable'
import { Piv } from '../../../../Piv/Piv'
import { ComponentIdentityMarker } from '../../../../tools/ComponentIdentityMarker/ComponentIdentityMarker'
import { Card } from '../../../../kits/Card/Card'
import { Flex } from '../../../../kits/Flex/Flex'
import { Heading } from '../../../../kits/Heading/Heading'
import { Text } from '../../../../kits/Text/Text'
import './focus-feedback.style'

/** 用真实按钮演示 Tab 和原生焦点，headless 保留示例自己声明的轮廓。 */
export function FocusFeedbackExample() {
  const { plugin: letFocusable } = focusable()
  const { plugin: letHeadlessFocusable } = focusable({ $headless: true })
  const { plugin: letWithinFocusable } = focusable({ includeChildren: true })
  return (
    <ComponentIdentityMarker componentName="FocusFeedbackExample" componentDescription="比较焦点外观与范围">
      <Card class="example-card">
        <Flex $col>
          <Heading level={2}>焦点反馈</Heading>
          <Text>按 Tab 查看导航轮廓；鼠标操作不额外画圈，文本编辑仍由浏览器判断。</Text>
          <Piv as="button" class="focusable-example-target" use={letFocusable}
            htmlProps={{ type: 'button' }}>默认焦点轮廓</Piv>
          <Piv as="button" class="focusable-example-headless" use={letHeadlessFocusable}
            htmlProps={{ type: 'button' }}>headless：保留紫色虚线</Piv>
          <Flex use={letWithinFocusable} class="focusable-example-group">
            <Text>后代焦点范围</Text>
            <Piv as="button" class="focusable-example-target" htmlProps={{ type: 'button' }}>内部操作一</Piv>
            <Piv as="button" class="focusable-example-target" htmlProps={{ type: 'button' }}>内部操作二</Piv>
          </Flex>
        </Flex>
      </Card>
    </ComponentIdentityMarker>
  )
}
