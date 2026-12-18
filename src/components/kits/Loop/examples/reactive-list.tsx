/**
 * 响应式重复内容示例。
 *
 * 展示列表追加后真实条目更新与空列表反馈。
 *
 * 让使用者直接观察 Loop 对重复内容的维护。
 */
import { Button, Loop, Flex, Heading, Text } from '../../..'
import { createState } from '@/foundation'

/**
 * 显示审核队列，可追加条目或清空队列观察空状态。
 * @returns 可追加或清空的审核列表
 * @example
 * <ReactiveListExample /> // 清空后显示空状态
 */
export function ReactiveListExample() {
  const items = createState(['核对结构', '检查输入输出'])
  return (
    <Flex $col>
      <Heading>Loop · 审核队列</Heading>
      <Flex>
        <Button
          onClick={() => {
            items.set(previous => [...previous, `新增检查 ${previous.length + 1}`])
          }}
        >
          添加检查
        </Button>
        <Button
          onClick={() => {
            items.set([])
          }}
        >
          清空队列
        </Button>
      </Flex>
      <Loop each={items} fallback={<Text>暂无检查项</Text>}>
        {item => <Text>{item}</Text>}
      </Loop>
    </Flex>
  )
}
