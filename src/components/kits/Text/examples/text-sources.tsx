/**
 * 纯文字呈现示例。
 *
 * 展示段落、原生重要性、提示及动态数字来源。
 *
 * 让使用者比较文字语义并观察来源更新。
 */
import { Button, Flex, Heading, Text, type TextController } from '../../..'
import { createState } from '@/foundation'
import { createRef } from '@/capabilities/createRef'

/**
 * 显示阅读进度，点击按钮会更新同一文字来源。
 * @returns 随进度更新的文字
 * @example
 * <TextSourcesExample /> // 点击后阅读进度改变
 */
export function TextSourcesExample() {
  const count = createState(1)
  const [progress, receiveProgress] = createRef<TextController>()
  return (
    <Flex $col>
      <Heading>Text · 阅读进度</Heading>
      <Text>说明按段落呈现，阅读进度由内容流组织。</Text>
      <Text strong>重要结果</Text>
      <Text tone="hint">
        读完一章后更新进度，也可以标记本次阅读完成。
      </Text>
      <Text tone="warning">
        注意核对尚未确认的信息。
      </Text>
      <Flex>
        <Text>已阅读章节</Text>
        <Text ref={receiveProgress}>{count}</Text>
      </Flex>
      <Button
        onClick={() => {
          count.set(previous => previous + 1)
        }}
      >
        读完一章
      </Button>
      <Button
        // 演示特殊命令对当前显示的干预；日常进度仍通过 count 来源更新。
        onClick={() => {
          progress.props?.('children').set('本次阅读完成')
        }}
      >
        标记本次完成
      </Button>
    </Flex>
  )
}
