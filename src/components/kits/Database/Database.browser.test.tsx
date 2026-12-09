/** 用真实浏览器验证 Source、列结构和共享轨道。 */
import { afterEach, beforeEach, expect, test } from 'vitest'
import { createState, render, val, type JSX } from '@/foundation'
import { cssRoot } from '@/style-system'
import { componentBoundaries } from '../../tools/kit'
import { Database } from './Database'
import type { DatabaseColumn, DatabaseWidth } from './Database.prop'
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

test('宽度关键字和列级覆盖持续读取 Source，表头与数据共用轨道', async () => {
  type Row = { description: string; rate: string }
  const defaultItemWidth = createState<DatabaseWidth | undefined>()
  const styleConfig = createState<{ $defaultItemWidth: DatabaseWidth } | undefined>()
  const override = createState<DatabaseWidth | undefined>()
  const title = createState<JSX.Element>('描述')
  const columns = createState<DatabaseColumn<Row>[]>([
    { title, render: row => row.description, $width: override },
    { title: '出现率', render: row => row.rate, $width: 'compact' },
  ])
  dispose = render(
    () => (
      <Database
        $defaultItemWidth={defaultItemWidth}
        $styleConfig={styleConfig}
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
  const auto = firstWidth()
  const rate = headings()[1].getBoundingClientRect().width
  expect(rate).toBeLessThan(auto)
  defaultItemWidth.set('compact')
  await expect.poll(firstWidth).toBeLessThan(auto)
  defaultItemWidth.set('wide')
  await expect.poll(firstWidth).toBeGreaterThan(auto)
  const wide = firstWidth()
  override.set('auto')
  await expect.poll(firstWidth).toBe(auto)
  override.set(undefined)
  await expect.poll(firstWidth).toBe(wide)
  defaultItemWidth.set('auto')
  await expect.poll(firstWidth).toBe(auto)
  styleConfig.set({ $defaultItemWidth: 'wide' })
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

test('说明跨列且宽度由列决定，表头和记录随列定义增减', async () => {
  const columns = createState<DatabaseColumn<string>[]>([
    { title: '名称', render: row => row },
    { title: '读数', render: () => '12.3%' },
  ])
  const data = createState(['甲'])
  const caption = createState<string | undefined>()
  dispose = render(
    () => <Database
      columns={columns}
      data={data}
      caption={caption}
      shadowProps={{ htmlProps: { 'aria-describedby': 'upstream-description' } }}
    />,
    host,
  )
  const table = () => host.querySelector('[role="table"]')
  const headings = () => [...host.querySelectorAll('[role="columnheader"]')]
  const columnRects = () => headings().map(cell => cell.getBoundingClientRect())
  await expect.poll(() => headings().length).toBe(2)
  expect(table()?.hasAttribute('aria-describedby')).toBe(false)
  const previous = columnRects()
  const descriptionText = '当前一组的完整定义，横跨所有列。'.repeat(8)
  caption.set(descriptionText)
  const description = () => host.querySelector('[role="caption"]')
  await expect.poll(() => description()?.textContent).toBe(descriptionText)
  const [left, right] = columnRects()
  expect(left.width).toBe(previous[0].width)
  expect(right.width).toBe(previous[1].width)
  const captionRect = description()!.getBoundingClientRect()
  expect(captionRect.left).toBe(left.left)
  expect(captionRect.right).toBe(right.right)
  expect(captionRect.height).toBeGreaterThan(left.height)
  expect(captionRect.bottom).toBeLessThanOrEqual(left.top)
  expect(table()?.getAttribute('aria-describedby')).toBe(description()?.id)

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
  caption.set(undefined)
  await expect.poll(description).toBeNull()
  expect(table()?.hasAttribute('aria-describedby')).toBe(false)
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
    const table = host.querySelector('[role="table"]')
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
