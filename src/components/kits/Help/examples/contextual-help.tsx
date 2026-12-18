/**
 * Help 的独立帮助入口示例。
 *
 * 演示默认问号、可替换触发内容和结构化说明。
 *
 * 让使用者直接操作并观察帮助入口与说明的关系。
 */
import { Flex, Heading, Help, Text } from '../../..'

/**
 * 展示不依附字段的问号入口，以及可替换的触发文字和模板说明。
 * @returns 带帮助入口的内容
 * @example
 * <ContextualHelpExample /> // 打开帮助查看说明
 */
export function ContextualHelpExample() {
  return (
    <Flex $col>
      <Heading>Help · 补充说明</Heading>
      <Flex>
        <Text>悬停或聚焦问号查看帮助</Text>
        <Help
          label="统计口径说明"
          tooltip={
            <Flex $col>
              <Text>成立率＝成立点数 ÷ 有效点数。</Text>
              <Text>只统计双方都有数据的时间范围。</Text>
            </Flex>
          }
        />
      </Flex>
      <Flex>
        <Text>入口内容也可以替换</Text>
        <Help
          label="自定义入口说明"
          trigger="i"
          tooltip="说明入口可以独立用于任何需要补充解释的位置。"
        />
      </Flex>
    </Flex>
  )
}
