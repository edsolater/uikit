/** 对照同组市场事件的描述和出现率，切换描述列的阅读空间。 */
import { createState, val } from '@/foundation'
import {
  Button,
  Database,
  Flex,
  Heading,
  Help,
  Percent,
  type TableColumnWidthPreset,
} from '../../..'

const widths = [
  { value: 'auto', label: '自动' },
  { value: 'compact', label: '紧凑' },
  { value: 'wide', label: '宽松' },
] as const

const events = [
  {
    name: '连续上涨',
    description: '观察窗口内的收盘价连续走高，成交量逐步放大。中间允许小幅回撤，窗口末尾的价格仍高于起点，且涨幅达到统计阈值。',
    count: 37,
  },
  {
    name: '快速回落',
    description: '价格短时间内下探，收盘价跌破窗口前半段的最低点。随后即使出现反弹，窗口末尾仍处于前半段的价格区间以下。',
    count: 18,
  },
  {
    name: '窄幅横盘',
    description: '价格在较窄区间内往复波动，窗口结束时接近起点。',
    count: 62,
  },
]

/**
 * 展示市场事件和列宽调整。
 * @returns 市场事件列表
 * @example
 * <MarketEventsExample /> // 查看市场记录
 */
export function MarketEventsExample() {
  const defaultColumnWidth = createState<TableColumnWidthPreset>('auto')
  return (
    <Flex $col>
      <Heading>市场事件记录</Heading>
      <Flex label="描述列宽度">
        {widths.map(
        // 标出当前列宽，点击切换档位
        option => (
          <Button
            small
            appearance={val(defaultColumnWidth) === option.value ? 'filled' : 'outlined'}
            htmlProps={{
              'aria-pressed': val(defaultColumnWidth) === option.value ? 'true' : 'false',
            }}
            onClick={() => {
              defaultColumnWidth.set(option.value)
            }}
          >
            {option.label}
          </Button>
        ))}
      </Flex>
      <Database
        label="市场事件"
        tableSettings={{ $defaultColumnWidth: defaultColumnWidth, $columnWidths: { 0: 'compact', 2: 'compact' } }}
        data={events}
        columns={[
          { title: '事件', render: row => row.name },
          { title: '定义', render: row => row.description },
          {
            title: <Flex $gap="compact">出现率<Help label="解释出现率" tooltip="以同一批 200 个观察窗口为分母。" /></Flex>,
            render: row => <Percent numerator={row.count} denominator={200} />,
          },
        ]}
      />
    </Flex>
  )
}
