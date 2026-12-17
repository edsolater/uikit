/** 用真实浏览器验证 Source、列结构和共享轨道。 */
import { afterEach, beforeEach, expect, test } from 'vitest'
import { createState, render, val, type JSX } from '@/foundation'
import { cssRoot } from '@/style-system'
import { componentBoundaries } from '../../tools/kit'
import { Content } from '../Content/Content'
import { Heading, Title } from '../Heading/Heading'
import { UIKitRoot } from '../UIKitRoot/UIKitRoot'
import { Database } from './Database'
import type { DatabaseColumn } from './Database.prop'
import type { TableColumnWidthPreset } from '../Table/Table.style'
import '@/css/uikit-root.css'

let host: HTMLElement
let style: HTMLStyleElement
let dispose: (() => void) | undefined
beforeEach(() => {
  host = document.body.appendChild(document.createElement('main'))
  host.style.width = '1000px'
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
})
afterEach(() => {
  dispose?.()
  host.remove()
  style.remove()
})

test('记录缺少显示字段时保留空单元格和后续列', () => {
  dispose = render(
    () => <Database<{ amount: number }> data={[{ amount: 12 }]} keys={['missing', 'amount']} />,
    host,
  )
  expect([...host.querySelectorAll('[role="cell"]')].map(cell => cell.textContent)).toEqual(['', '12'])
})

test('宽度关键字和列级覆盖持续读取 Source，表头与数据共用轨道', async () => {
  type Row = { description: string; rate: string }
  const defaultColumnWidth = createState<TableColumnWidthPreset | undefined>()
  const styleConfig = createState<{ $defaultColumnWidth: TableColumnWidthPreset } | undefined>()
  const override = createState<TableColumnWidthPreset | undefined>()
  const title = createState<JSX.Element>('描述')
  const columns = createState<DatabaseColumn<Row>[]>([
    { title, render: row => row.description },
    { title: '出现率', render: row => row.rate },
  ])
  dispose = render(
    () => (
      <Database
        tableSettings={{
          $defaultColumnWidth: defaultColumnWidth,
          $columnWidths: { 0: override, 1: 'compact' },
          $styleConfig: styleConfig,
        }}
        columns={columns}
        data={[
          {
            description: '这是一段需要充分阅读空间的描述。'.repeat(12),
            rate: '27.2%',
          },
          { description: '较短描述', rate: '24.3%' },
        ]}
      />
    ),
    host,
  )

  const headings = () => [...host.querySelectorAll('[role="columnheader"]')]
  const firstWidth = () => headings()[0]?.getBoundingClientRect().width ?? 0
  await expect.poll(firstWidth).toBeGreaterThan(0)
  expect(host.querySelector('[role="tablist"]')).toBeNull()
  const auto = firstWidth()
  const rate = headings()[1].getBoundingClientRect().width
  expect(rate).toBeLessThan(auto)
  defaultColumnWidth.set('compact')
  await expect.poll(firstWidth).toBeLessThan(auto)
  defaultColumnWidth.set('wide')
  await expect.poll(firstWidth).toBeGreaterThan(auto)
  const wide = firstWidth()
  override.set('auto')
  await expect.poll(firstWidth).toBe(auto)
  override.set(undefined)
  await expect.poll(firstWidth).toBe(wide)
  defaultColumnWidth.set('auto')
  await expect.poll(firstWidth).toBe(auto)
  styleConfig.set({ $defaultColumnWidth: 'wide' })
  await expect.poll(firstWidth).toBe(wide)
  styleConfig.set(undefined)
  await expect.poll(firstWidth).toBe(auto)
  expect(headings()[1].getBoundingClientRect().width).toBe(rate)
  title.set('内容定义')
  await expect.poll(() => headings()[0].textContent).toBe('内容定义')

  const headingRects = headings().map(cell => cell.getBoundingClientRect())
  const [, ...rows] = host.querySelectorAll('[role="row"]')
  for (const row of rows) {
    expect([...row.children].map(cell => {
      const { x, width } = cell.getBoundingClientRect()
      return { x, width }
    })).toEqual(headingRects.map(({ x, width }) => ({ x, width })))
  }
})

test('整组说明按容器宽度折行，表头和记录随列定义增减', async () => {
  const columns = createState<DatabaseColumn<string>[]>([
    { title: '名称', render: row => row },
    { title: '读数', render: () => '12.3%' },
  ])
  const data = createState(['甲'])
  const descriptionSource = createState<string | undefined>()
  dispose = render(
    () => <Database
      columns={columns}
      data={data}
      description={descriptionSource}
      shadowProps={{ htmlProps: { 'aria-describedby': 'upstream-description' } }}
    />,
    host,
  )
  const group = () => host.querySelector('[role="group"]')!
  const table = () => host.querySelector('[role="table"]')
  const headings = () => [...host.querySelectorAll('[role="columnheader"]')]
  const columnRects = () => headings().map(cell => cell.getBoundingClientRect())
  await expect.poll(() => headings().length).toBe(2)
  expect(group().hasAttribute('aria-describedby')).toBe(false)
  const previous = columnRects()
  const descriptionText = '当前一组记录共用的统计口径和说明。'.repeat(8)
  descriptionSource.set(descriptionText)
  const description = () => host.querySelector('.Database .Description')
  await expect.poll(() => description()?.textContent).toBe(descriptionText)
  const [left, right] = columnRects()
  expect(left.width).toBe(previous[0].width)
  expect(right.width).toBe(previous[1].width)
  const descriptionRect = description()!.getBoundingClientRect()
  expect(descriptionRect.left).toBe(left.left)
  expect(descriptionRect.right).toBe(group().getBoundingClientRect().right)
  expect(descriptionRect.height).toBeGreaterThan(0)
  expect(descriptionRect.bottom).toBeLessThanOrEqual(left.top)
  expect(group().getAttribute('aria-describedby')).toBe(description()?.id)
  expect(table()?.contains(description())).toBe(false)

  const initialColumns = val(columns)
  columns.set([...initialColumns, { title: '补充', render: () => '丙' }])
  await expect.poll(() => headings().length).toBe(3)
  expect([...host.querySelectorAll('[role="cell"]')].map(cell => cell.textContent))
    .toEqual(['甲', '12.3%', '丙'])
  data.set([])
  await expect.poll(() => host.querySelectorAll('[role="cell"]').length).toBe(0)
  expect(headings()).toHaveLength(3)

  columns.set([])
  await expect.poll(table).toBeNull()
  columns.set(initialColumns)
  await expect.poll(() => headings().length).toBe(2)
  expect(description()?.textContent).toBe(descriptionText)
  descriptionSource.set(undefined)
  await expect.poll(description).toBeNull()
  expect(group().hasAttribute('aria-describedby')).toBe(false)
})

test('窄容器内横向滚动，组件定位框覆盖真实滚动主体', async () => {
  host.style.width = '70px'
  dispose = render(
    () => (
      <Database
        columns={[
          { title: '名称', render: row => row },
          { title: '读数', render: () => '12.3%' },
          { title: '补充', render: () => '丙' },
        ]}
        data={['待查看']}
      />
    ),
    host,
  )
  await expect.poll(() => {
    const table = host.querySelector('.Table')
    return table && table.scrollWidth > table.clientWidth && table.clientWidth === 70
  }).toBe(true)
  const boundary = [...componentBoundaries].find(item => item.componentName === 'Database')!
  const range = document.createRange()
  range.setStartAfter(boundary.start)
  range.setEndBefore(boundary.end)
  expect(range.cloneContents().querySelector('[role="table"]')).not.toBeNull()
  expect(host.children).toHaveLength(1)
  dispose?.()
  dispose = undefined
  expect(componentBoundaries.has(boundary)).toBe(false)
})

test('页面、明细和数据集按内容归属自动定级，同级主题互不影响', async () => {
  dispose = render(() => (
    <Content>
      <Heading>参数探索</Heading>
      <Content>
        <Title>参数明细</Title>
        <Content><Heading>逐段成绩</Heading></Content>
        <Database title="曲线参数" description="每条记录对应一个信号" data={[]} columns={[]} views={['json', 'table']} />
      </Content>
    </Content>
  ), host)
  const headings = () => [...host.querySelectorAll('.Heading')].map(node => [node.tagName, node.textContent])
  await expect.poll(headings).toEqual([
    ['H1', '参数探索'], ['H2', '参数明细'], ['H3', '逐段成绩'], ['H3', '曲线参数'],
  ])
  const title = host.querySelector('.Database h3')
  const descriptionId = host.querySelector('.Database')!.getAttribute('aria-describedby')
  expect(host.querySelectorAll('.Database .Description')).toHaveLength(1)
  expect(host.querySelector(`.Database .Description [id="${descriptionId}"]`)?.textContent).toBe('每条记录对应一个信号')
  host.querySelectorAll<HTMLElement>('[role="tab"]')[1].click()
  await expect.poll(() => host.querySelector('.Json')).toBeNull()
  expect(host.querySelector('.Database h3')).toBe(title)
})

test('JSON 保留原值并折行，切到表格后按列展示最新数据', async () => {
  host.style.width = '180px'
  const data = createState([{ identity: 'signal'.repeat(40), H: 0.123456789 }])
  dispose = render(() => (
    <UIKitRoot>
      <Database
        views={['json', 'table']}
        defaultView="json"
        description="同一组参数"
        data={data}
        tableSettings={{ $compact: true, $stickyFirstColumn: true }}
        columns={[
          { title: '信号', render: () => '信号名称' },
          { title: '参数', render: row => row.H.toPrecision(3) },
        ]}
      />
    </UIKitRoot>
  ), host)
  const json = () => host.querySelector('.Json')?.textContent
  const tabs = () => host.querySelectorAll<HTMLElement>('[role="tab"]')
  await expect.poll(json).toBe(JSON.stringify(val(data), null, 2))
  expect(getComputedStyle(host.querySelector('.Json')!).fontFamily)
    .toBe(getComputedStyle(host.querySelector('.UIKitRoot')!).fontFamily)
  expect(host.scrollWidth).toBe(host.clientWidth)
  expect(host.querySelector('.Table')).toBeNull()
  const description = host.querySelector('.Database .Description')
  expect(description?.textContent).toBe('同一组参数')
  tabs()[1].click()
  await expect.poll(() => host.querySelector('.Table')?.textContent).toContain('0.123')
  expect(json()).toBeUndefined()
  expect(host.querySelector('.Database .Description')).toBe(description)
  expect(host.querySelectorAll('.Database .Description')).toHaveLength(1)
  expect(getComputedStyle(host.querySelector('[role="cell"]')!).position).toBe('sticky')
  data.set([{ identity: 'new', H: 0.432198 }])
  await expect.poll(() => host.querySelector('.Table')?.textContent).toContain('0.432')
  tabs()[0].click()
  await expect.poll(json).toBe(JSON.stringify(val(data), null, 2))
  data.set([])
  await expect.poll(json).toBe('[]')
})
