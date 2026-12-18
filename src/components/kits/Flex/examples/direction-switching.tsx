/**
 * Flex 的默认排列与可选配置示例。
 *
 * 用 $col 切换排列，展示配置优先顺序和原生行间隙线。
 *
 * 让使用者观察无需配置的效果，以及确有排列差异时的用法。
 */
import { Button, Flex, Text } from '../../..'
import { createState } from '@/foundation'
/**
 * 按默认横排显示同组动作，操作按钮可切换为纵向排列或恢复默认。
 * @returns 可切换排列方向的操作区
 * @example
 * <DirectionSwitchingExample /> // 点击后切换横排和纵排
 */
export function DirectionSwitchingExample() {
  const column = createState(false)
  return (
    <Flex>
      <Text>默认排列相关操作，按钮保留自己的外观。</Text>
      <Button
        onClick={() => {
          column.set(value => !value)
        }}
      >
        切换排列方向
      </Button>
      <Flex $col={column}>
        <Button>保存草稿</Button>
        <Button outlined>提交审核</Button>
        <Button plain>取消</Button>
      </Flex>
      <Flex $col $styleConfig={{ $row: true }}>
        <Text>快捷属性声明纵排。</Text>
        <Text>显式 $styleConfig 优先，最终仍按横排显示。</Text>
      </Flex>
      <Flex
        $col
        $height="8rem"
        $overflowY="auto"
        $rowRule="1px solid color-mix(in oklab, currentColor 25%, transparent)"
        label="交班记录"
      >
        <Text>设备巡检：无待处理告警。</Text>
        <Text>工单交接：更换滤芯后复测压力。</Text>
        <Text>备件盘点：两套备用滤芯已入库。</Text>
        <Text>下班巡查：确认机房门禁和照明。</Text>
      </Flex>
    </Flex>
  )
}
