/** 对照同组市场事件的描述和出现率，切换描述列的阅读空间。 */
import { createState, stateView } from '@/foundation'
import {
  Button,
  Database,
  Flow,
  Heading,
  Percent,
  type ButtonAppearance,
  type DatabaseWidth,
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

export function MarketEventsExample() {
  const defaultItemWidth = createState<DatabaseWidth>('auto')
  return (
    <Flow $col>
      <Heading level={2}>市场事件记录</Heading>
      <Flow label="描述列宽度">
        {widths.map(option => (
          <Button
            small
            appearance={stateView<ButtonAppearance>(() =>
              defaultItemWidth() === option.value ? 'filled' : 'outlined',
            )}
            htmlProps={{
              'aria-pressed': () =>
                defaultItemWidth() === option.value ? 'true' : 'false',
            }}
            onClick={() => {
              defaultItemWidth.set(option.value)
            }}
          >
            {option.label}
          </Button>
        ))}
      </Flow>
      <Database
        label="市场事件"
        caption="以下出现率均以同一批 200 个观察窗口为分母。"
        $defaultItemWidth={defaultItemWidth}
        data={events}
        columns={[
          { title: '事件', render: row => row.name, $width: 'compact' },
          { title: '定义', render: row => row.description },
          {
            title: '出现率',
            render: row => <Percent numerator={row.count} denominator={200} />,
            $width: 'compact',
          },
        ]}
      />
    </Flow>
  )
}
