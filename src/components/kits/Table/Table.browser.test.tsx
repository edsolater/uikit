/**
 * Table 原始记录与列显示契约的浏览器验收。
 *
 * 检查合成列、动态来源、行号、提示与实际单元格样式。
 *
 * 保证应用使用公开输入即可替换自己的表格结构。
 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createState, flush, render, val, type Val } from '@/foundation'
import { cssRoot, cssTokenName } from '@/style-system'
import { Table } from './Table'
import { Database } from '../Database/Database'
import type { DatabaseController } from '../Database/Database.prop'
import type { TableController, TableSettings } from './Table.prop'
import { columnWidthToken, columnMinWidthToken } from './Table.style'
import { RecordTableExample } from './examples/record-table'
import '@/css/uikit-root.css'

let host: HTMLElement
let style: HTMLStyleElement
let dispose: (() => void) | undefined
/** 每个用例进入前的根主题，清理时恢复。 */
let originalTheme: string | null
beforeEach(() => {
  originalTheme = document.documentElement.getAttribute('data-theme')
  host = document.body.appendChild(document.createElement('div'))
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
})
afterEach(() => {
  dispose?.()
  host.remove()
  style.remove()
  if (originalTheme === null) document.documentElement.removeAttribute('data-theme')
  else document.documentElement.setAttribute('data-theme', originalTheme)
})

test('Controller 替换行键函数后按新顺序复用原有行', () => {
  let controller!: TableController
  dispose = render(() => (
    <Table rowCount={2} columnCount={1} rowKey={index => String(index)}
      renderCell={index => index} ref={current => { controller = current }} />
  ), host)
  const rows = () => host.querySelectorAll('[role="row"]')
  const [first, second] = rows()
  controller.props('rowKey').set(() => index => String(1 - index))
  flush()
  expect(rows()[0]).toBe(second)
  expect(rows()[1]).toBe(first)
  expect(rows()[0].textContent).toBe('0')
})

test('无表头的乘法表按坐标直接生成，首行从 1 开始计数', () => {
  const count = createState(9)
  dispose = render(() => (
    <Table rowCount={count} columnCount={9} renderCell={(row, column) => (row + 1) * (column + 1)} />
  ), host)
  const table = host.querySelector('[role="table"]')!
  expect(table.querySelector('[role="columnheader"]')).toBeNull()
  expect(table.getAttribute('aria-rowcount')).toBe('9')
  expect(table.querySelector('[role="row"]')?.getAttribute('aria-rowindex')).toBe('1')
  expect(table.querySelectorAll('[role="cell"]')[80]?.textContent).toBe('81')
  count.set(2)
  flush()
  expect(table.querySelectorAll('[role="cell"]')).toHaveLength(18)
})

test('JSX 属性直接读取 State 属性节点，行列计数和索引持续更新', () => {
  const first = { name: '甲', value: 1 }
  const second = { name: '乙', value: 2 }
  const rows = createState([first])
  const keys = createState<(keyof typeof first)[]>(['name'])
  dispose = render(() => <Database data={rows} keys={keys} />, host)
  const table = host.querySelector('[role="table"]')!
  const firstRow = host.querySelector('.Table-row')!
  expect(table.getAttribute('aria-rowcount')).toBe('2')
  expect(table.getAttribute('aria-colcount')).toBe('1')
  rows.set([second, first])
  keys.set(['value', 'name'])
  flush()
  expect(table.getAttribute('aria-rowcount')).toBe('3')
  expect(table.getAttribute('aria-colcount')).toBe('2')
  expect(firstRow.getAttribute('aria-rowindex')).toBe('3')
  expect(firstRow.querySelectorAll('[role="cell"]')[1]!.getAttribute('aria-colindex')).toBe('2')
  const moved = firstRow.querySelectorAll('[role="cell"]')[1]!
  expect(getComputedStyle(moved).gridColumnStart).toBe('2')
  expect(getComputedStyle(moved).gridRowStart).toBe('3')
  expect(getComputedStyle(moved, '::before').content).toBe('none')
  expect(host.querySelectorAll('.Table-row')[1]).toBe(firstRow)
})

test('格子以坐标和强度供值，显式覆盖退出后恢复原值', () => {
  const intensity = createState<number | null | undefined>(0)
  const config = createState<Val<TableSettings['$styleConfig']>>(undefined)
  dispose = render(() => (
    <Table
      rowCount={1}
      columnCount={2}
      renderCell={(_, column) => column}
      cellIntensity={(_, column) => column === 1 ? val(intensity) : undefined}
      $styleConfig={config}
    />
  ), host)
  const [first, second] = host.querySelectorAll('[role="cell"]')
  const style = getComputedStyle(second)
  expect(style.gridColumnStart).toBe('2')
  expect(style.backgroundColor).toMatch(/(?:\/ 0\.04|, 0\.04)\)$/)
  expect(style.fontWeight).toBe('650')
  expect(getComputedStyle(first).fontWeight).toBe('400')
  config.set({ $cellStyleConfig: { $cellColumn: 3, $cellRow: 2, $tableCellIntensity: 1 } })
  flush()
  expect(style.gridColumnStart).toBe('3')
  expect(style.gridRowStart).toBe('2')
  expect(style.backgroundColor).toMatch(/(?:\/ 0\.27|, 0\.27)\)$/)
  config.set(undefined)
  intensity.set(undefined)
  flush()
  expect(style.gridColumnStart).toBe('2')
  expect(style.gridRowStart).toBe('1')
  expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(style.fontWeight).toBe('400')
  expect(getComputedStyle(first, '::before').content).toBe('""')
})

test('重复记录各自占行，相同列键只挂载一次', () => {
  const row = { name: '同一记录', amount: 5 }
  const rows = createState([row, row])
  const keys = createState<(keyof typeof row)[]>(['name', 'amount', 'name'])
  dispose = render(() => <Database data={rows} keys={keys} />, host)
  const bodyRow = host.querySelector('.Table-body .Table-row')!
  const cell = bodyRow.querySelector('[role="cell"]')!
  expect(host.querySelectorAll('.Table-body .Table-row')).toHaveLength(2)
  expect(host.querySelectorAll('[role="columnheader"]')).toHaveLength(2)
  expect(host.querySelector('[role="table"]')?.getAttribute('aria-colcount')).toBe('2')
  expect(cell.getAttribute('aria-colindex')).toBe('1')
  expect(bodyRow.querySelectorAll('[role="cell"]')).toHaveLength(2)
  rows.set([row])
  flush()
  expect(host.querySelector('.Table-body .Table-row')).toBe(bodyRow)
  expect(bodyRow.contains(cell)).toBe(true)
})

test('普通表格在容器改变后收敛，不因共享单元格过渡持续改变轨道', async () => {
  host.style.width = '700px'
  dispose = render(
    () => (
      <Database
        data={[
          { name: '甲', value: '第一项', note: '内容' },
          { name: '乙', value: '第二项', note: '更多内容' },
        ]}
      />
    ),
    host,
  )
  const grid = host.querySelector<HTMLElement>('.Table-grid')!
  for (let i = 0; i < 40; i++) await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
  host.style.width = '1100px'
  const widths: string[] = []
  for (let i = 0; i < 120; i++) {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    widths.push(getComputedStyle(grid).gridTemplateColumns)
  }
  expect(new Set(widths.slice(-30)).size).toBe(1)
})

test('替换或清空渲染器更新原表头和单元格，不重建行列', () => {
  type Row = { name: string }
  const row: Row = { name: '甲' }
  const originalHeading = vi.fn(() => Symbol('原表头'))
  const nextHeading = vi.fn((key: string) => `新表头：${key}`)
  const amount = createState(12n)
  let controller!: DatabaseController<Row>
  dispose = render(
    () => (
      <Database
        data={[row]}
        renderParts={{
          tableHead: { name: originalHeading },
          tableCell: { name: () => amount },
        }}
        ref={current => {
          controller = current
        }}
      />
    ),
    host,
  )
  const heading = host.querySelector('[role="columnheader"]')!
  const bodyRow = host.querySelector('.Table-body .Table-row')!
  const cell = bodyRow.querySelector('[role="cell"]')!
  expect(heading.textContent).toBe('Symbol(原表头)')
  expect(cell.textContent).toBe('12')
  amount.set(15n)
  flush()
  expect(cell.textContent).toBe('15')

  controller.props('renderParts').set({
    tableHead: { name: nextHeading },
    tableCell: {
      name: (value, key, original, index) => `${key}:${value}:${original === row}:${index}`,
    },
  })
  flush()
  expect(host.querySelector('[role="columnheader"]')).toBe(heading)
  expect(host.querySelector('.Table-body .Table-row')).toBe(bodyRow)
  expect(host.querySelector('[role="cell"]')).toBe(cell)
  expect(heading.textContent).toBe('新表头：name')
  expect(cell.textContent).toBe('name:甲:true:0')

  controller.props('renderParts').set(undefined)
  flush()
  expect(host.querySelector('[role="columnheader"]')).toBe(heading)
  expect(host.querySelector('[role="cell"]')).toBe(cell)
  expect(heading.textContent).toBe('name')
  expect(cell.textContent).toBe('甲')
  expect(originalHeading).toHaveBeenCalledTimes(1)
  expect(nextHeading).toHaveBeenCalledTimes(1)
})

test('空数据保留合成表头，原行与行号持续更新，提示和比例样式由表格承担', () => {
  type Row = { name: string; detail: { owner: string }; ratio: number | null }
  const first: Row = { name: '甲', detail: { owner: '小林' }, ratio: null }
  const second: Row = { name: '乙', detail: { owner: '小陈' }, ratio: 1 }
  const rows = createState<Row[]>([])
  const keys = createState<('summary' | 'name' | 'ratio')[]>(['summary', 'ratio', 'name'])
  const $compact = createState(true)
  dispose = render(
    () => (
      <Database
        data={rows}
        keys={keys}
        tableSettings={{ $columnMinWidths: { summary: 240 }, $compact }}

        cellTitle={{ summary: (row, index) => `${row.detail.owner}:${index}` }}
        cellIntensity={{ ratio: row => row.ratio }}
        renderParts={{
          tableHead: {
            summary: () => '摘要',
            ratio: () => '比例',
            name: () => '名称',
          },
          tableCell: {
            summary: (value, key, row, index) => <span>{`${key}:${String(value)}:${index}:${row.detail.owner}`}</span>,
            name: (value, key) => `${key}:${value.toUpperCase()}`,
            ratio: value => (value === null ? '无比例' : `${value * 100}%`),
          },
        }}
      />
    ),
    host,
  )
  expect([...host.querySelectorAll('[role="columnheader"]')].map(cell => cell.textContent)).toEqual([
    '摘要',
    '比例',
    '名称',
  ])
  expect(host.querySelectorAll('.Table-body .Table-row')).toHaveLength(0)
  rows.set([first, second])
  flush()
  const cells = host.querySelectorAll<HTMLElement>('.Table-body .Table-row:first-child [role="cell"]')
  expect(cells[0]!.textContent).toBe('summary:undefined:0:小林')
  expect(cells[0]!.title).toBe('小林:0')
  expect(getComputedStyle(cells[0]!).minWidth).toBe('240px')
  expect(getComputedStyle(cells[0]!).whiteSpace).toBe('nowrap')
  expect(getComputedStyle(cells[0]!).fontSize).toBe('13px')
  expect(getComputedStyle(cells[0]!).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(cells[1]!).backgroundColor).toMatch(/(?:\/ 0\.04|, 0\.04)\)$/)
  expect(getComputedStyle(host.querySelectorAll('.Table-body .Table-row')[1]!.children[1]!).backgroundColor).toMatch(
    /(?:\/ 0\.27|, 0\.27)\)$/,
  )
  expect(getComputedStyle(host.querySelector('[role="table"]')!).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(host.querySelector('[role="columnheader"]')!).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  const lightForeground = getComputedStyle(cells[0]!).color
  const lightIntensity = getComputedStyle(cells[1]!).backgroundColor
  const previousTheme = document.documentElement.getAttribute('data-theme')
  document.documentElement.setAttribute('data-theme', 'dark')
  expect(getComputedStyle(host.querySelector('[role="table"]')!).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(cells[0]!).color).not.toBe(lightForeground)
  expect(getComputedStyle(cells[1]!).backgroundColor).not.toBe(lightIntensity)
  expect(getComputedStyle(cells[1]!).color).not.toBe(
    getComputedStyle(host.querySelector('[role="table"]')!).backgroundColor,
  )
  if (previousTheme === null) document.documentElement.removeAttribute('data-theme')
  else document.documentElement.setAttribute('data-theme', previousTheme)
  rows.set([second, first])
  $compact.set(false)
  flush()
  expect(host.querySelector('.Table-body [role="cell"]')!.textContent).toBe('summary:undefined:0:小陈')
  expect(host.querySelector<HTMLElement>('.Table-body [role="cell"]')!.title).toBe('小陈:0')
  expect(getComputedStyle(host.querySelector('.Table-body [role="cell"]')!).whiteSpace).toBe('normal')
  keys.set(['name'])
  flush()
  expect(host.querySelectorAll('[role="columnheader"]')).toHaveLength(1)
  expect(host.querySelector('.Table-body [role="cell"]')!.textContent).toBe('name:乙')
})

test.each([false, true])('列来源在启用ref=%s时持续更新，清空后回到首行字段', withRef => {
  type Row = { name: string; ratio: number }
  const keys = createState<(keyof Row)[] | undefined>(['name'])
  dispose = render(
    () => <Database data={[{ name: '甲', ratio: 0.5 }]} keys={val(keys)} ref={withRef ? () => {} : undefined} />,
    host,
  )
  expect([...host.querySelectorAll('[role="columnheader"]')].map(cell => cell.textContent)).toEqual(['name'])
  expect([...host.querySelectorAll('[role="cell"]')].map(cell => cell.textContent)).toEqual(['甲'])

  keys.set(['ratio'])
  flush()
  expect([...host.querySelectorAll('[role="columnheader"]')].map(cell => cell.textContent)).toEqual(['ratio'])
  expect([...host.querySelectorAll('[role="cell"]')].map(cell => cell.textContent)).toEqual(['0.5'])

  keys.set([])
  flush()
  expect(host.querySelector('[role="columnheader"]')).toBeNull()
  expect(host.querySelector('[role="cell"]')).toBeNull()

  keys.set(undefined)
  flush()
  expect([...host.querySelectorAll('[role="columnheader"]')].map(cell => cell.textContent)).toEqual(['name', 'ratio'])
  expect([...host.querySelectorAll('[role="cell"]')].map(cell => cell.textContent)).toEqual(['甲', '0.5'])
})

test('可选单元格提示未提供或清空时没有原生title，提示随原始行和索引更新', () => {
  const rows = createState([
    { name: '甲', p95: 0.499 },
    { name: '乙', p95: 0.5 },
  ])
  const hint = createState<string | undefined>(undefined)
  dispose = render(
    () => (
      <Database
        data={rows}
        keys={['p95', 'summary']}
        cellTitle={{
          summary: (row, index) => (val(hint) === undefined ? undefined : `${val(hint)}:${row.name}:${index}`),
        }}
        renderParts={{
          tableCell: {
            p95: value => `${value * 100}%`,
            summary: (_value, _key, row) => row.name,
          },
        }}
      />
    ),
    host,
  )
  expect([...host.querySelectorAll('[role="cell"]')].every(cell => !cell.hasAttribute('title'))).toBe(true)
  hint.set('说明')
  flush()
  expect(host.querySelectorAll('[role="cell"]')[1]!.getAttribute('title')).toBe('说明:甲:0')
  expect(host.querySelector('[role="cell"]')!.hasAttribute('title')).toBe(false)
  rows.set([
    { name: '乙', p95: 0.5 },
    { name: '甲', p95: 0.499 },
  ])
  flush()
  expect(host.querySelectorAll('[role="cell"]')[1]!.getAttribute('title')).toBe('说明:乙:0')
  hint.set(undefined)
  flush()
  expect([...host.querySelectorAll('[role="cell"]')].every(cell => !cell.hasAttribute('title'))).toBe(true)
})

test('默认列来自当前首行，示例实际呈现普通、合成与大数据表格', async () => {
  dispose = render(
    () => (
      <Database
        data={['共同', '新增']}
        keys={['summary']}
        renderParts={{
          tableCell: {
            summary: (_value, _key, row, index) => `${row}:${index}`,
          },
        }}
      />
    ),
    host,
  )
  expect([...host.querySelectorAll('[role="cell"]')].map(cell => cell.textContent)).toEqual(['共同:0', '新增:1'])
  dispose()
  const first = createState('初始')
  const rows = createState<Record<string, string | typeof first>[]>([{ first }])
  dispose = render(() => <Database data={rows} />, host)
  expect(host.querySelector('[role="columnheader"]')!.textContent).toBe('first')
  first.set('字段更新')
  flush()
  expect(host.querySelector('[role="cell"]')!.textContent).toBe('字段更新')
  rows.set([{ second: '更新' }])
  flush()
  expect(host.querySelector('[role="columnheader"]')!.textContent).toBe('second')
  expect(host.querySelector('[role="cell"]')!.textContent).toBe('更新')
  dispose()
  dispose = render(
    () => (
      <Database
        data={[{ nested: '外表' }]}
        tableSettings={{ $columnMinWidths: { nested: 240 } }}
        renderParts={{
          tableCell: { nested: () => <Database data={[{ value: '内表' }]} /> },
        }}
      />
    ),
    host,
  )
  expect(getComputedStyle(host.querySelector('[role="cell"] [role="cell"]')!).minWidth).toBe('auto')
  dispose()
  dispose = render(() => <RecordTableExample />, host)
  expect(host.querySelectorAll('[role="table"]')).toHaveLength(4)
  expect(host.textContent).toContain('1. 接口整理 · 小林')
  expect(host.textContent).toContain('50%')
  flush()
  await expect.poll(() => host.querySelector('[aria-label="查看项目 1的进度"]')).not.toBeNull()
  const exampleCell = host.querySelector<HTMLElement>('[aria-label="查看项目 1的进度"]')!
  exampleCell.click()
  flush()
  expect(host.textContent).toContain('已选择项目 1')
  expect(
    host.querySelectorAll('[role="table"]')[1]!.querySelector('[role="cell"]')!.getBoundingClientRect().height,
  ).toBeGreaterThan(0)
  const largeTable = host.querySelectorAll<HTMLElement>('.Table')[3]!
  // 等首批内容测完再滚动，避免把初始的 1px 占位误当成表格末端。
  await expect.poll(() => largeTable.querySelector('.Table-cell')).not.toBeNull()
  await expect.poll(() => largeTable.scrollHeight).toBeGreaterThan(largeTable.clientHeight)
  largeTable.scrollTop = largeTable.scrollHeight
  largeTable.scrollLeft = largeTable.scrollWidth
  await expect.poll(() => largeTable.querySelector('[aria-label="查看记录 1000的指标 100"]')).not.toBeNull()
  largeTable.querySelector<HTMLElement>('[aria-label="查看记录 1000的指标 100"]')!.click()
  flush()
  expect(host.textContent).toContain('记录 1000 · 指标 100 · 值 100000')
})

test.each([false, true])('初始无配置的表格在启用ref=%s时，表头和正文跟随业务列宽的增删与替换', withRef => {
  const row = { name: '合同', amount: 100 }
  const declarations = createState<TableSettings>({})
  dispose = render(
    () => <Database data={[row]} tableSettings={val(declarations)} ref={withRef ? () => {} : undefined} />,
    host,
  )
  const cells = [...host.querySelectorAll<HTMLElement>('[role="columnheader"], [role="cell"]')]
  const widthToken = cssTokenName(columnWidthToken)
  const widths = () => cells.map(cell => cell.style.getPropertyValue(widthToken))
  expect(widths()).toEqual(['', '', '', ''])
  declarations.set({ $columnWidths: { name: '80px', amount: '140px' } })
  flush()
  expect(widths()).toEqual(['80px', '140px', '80px', '140px'])
  declarations.set({ $columnWidths: { amount: '96px', other: '120px' } })
  flush()
  expect(widths()).toEqual(['', '96px', '', '96px'])
  declarations.set({})
  flush()
  expect(widths()).toEqual(['', '', '', ''])
})

test('统一配置按列绑定动态宽度，清空恢复根默认且保持原表头与单元格', () => {
  type Row = { name: string; ratio: number }
  const $nameWidth = createState<string | undefined>('180px')
  const $ratioWidth = createState('90px')
  const $nameMinWidth = createState<number | undefined>(80)
  const $compact = createState(true)
  const $styleConfig = createState<Val<TableSettings['$styleConfig']>>({
    $compact,
    $columnWidths: { name: $nameWidth, ratio: $ratioWidth },
    $columnMinWidths: { name: $nameMinWidth, ratio: 40 },
  })
  let controller!: DatabaseController<Row>
  dispose = render(
    () => (
      <>
        <Database
          data={[{ name: '甲', ratio: 0.5 }]}
          tableSettings={{ $styleConfig }}
          ref={current => {
            controller = current
          }}
        />
        <Database data={[{ name: '默认', ratio: 0 }]} />
      </>
    ),
    host,
  )
  const roots = host.querySelectorAll<HTMLElement>('.Table')
  const heads = roots[0]!.querySelectorAll<HTMLElement>('[role="columnheader"]')
  const cells = roots[0]!.querySelectorAll<HTMLElement>('[role="cell"]')
  const defaultCell = roots[1]!.querySelector<HTMLElement>('[role="cell"]')!
  const widthName = cssTokenName(columnWidthToken)
  const minWidthName = cssTokenName(columnMinWidthToken)
  const widthDefault = columnWidthToken.default
  const minWidthDefault = columnMinWidthToken.default

  expect(getComputedStyle(heads[0]!).getPropertyValue(widthName)).toBe('180px')
  expect(getComputedStyle(cells[0]!).getPropertyValue(widthName)).toBe('180px')
  expect(getComputedStyle(cells[1]!).getPropertyValue(widthName)).toBe('90px')
  expect(getComputedStyle(cells[0]!).minWidth).toBe('80px')
  expect(getComputedStyle(cells[1]!).minWidth).toBe('40px')
  expect(getComputedStyle(cells[0]!).whiteSpace).toBe('nowrap')
  expect(getComputedStyle(defaultCell).minWidth).toBe('auto')
  expect(defaultCell.style.getPropertyValue(widthName)).toBe('')

  $nameWidth.set('220px')
  $nameMinWidth.set(110)
  $compact.set(false)
  flush()
  expect(roots[0]!.querySelector('[role="columnheader"]')).toBe(heads[0])
  expect(roots[0]!.querySelector('[role="cell"]')).toBe(cells[0])
  expect(getComputedStyle(heads[0]!).getPropertyValue(widthName)).toBe('220px')
  expect(getComputedStyle(cells[0]!).getPropertyValue(widthName)).toBe('220px')
  expect(getComputedStyle(cells[1]!).getPropertyValue(widthName)).toBe('90px')
  expect(getComputedStyle(cells[0]!).minWidth).toBe('110px')
  expect(getComputedStyle(cells[0]!).whiteSpace).toBe('normal')

  $styleConfig.set({ $columnWidths: { ratio: '130px' } })
  flush()
  expect(cells[0]!.style.getPropertyValue(widthName)).toBe('')
  expect(cells[0]!.style.getPropertyValue(minWidthName)).toBe('')
  expect(getComputedStyle(cells[0]!).getPropertyValue(widthName)).toBe('auto')
  expect(getComputedStyle(cells[1]!).getPropertyValue(widthName)).toBe('130px')

  controller.props('tableSettings').set({
    $columnWidths: { name: '75px' },
    $columnMinWidths: { name: 55 },
  })
  flush()
  expect(getComputedStyle(cells[0]!).getPropertyValue(widthName)).toBe('75px')
  expect(getComputedStyle(cells[0]!).minWidth).toBe('55px')
  controller.props('tableSettings').set(undefined)
  flush()
  expect(cells[0]!.style.getPropertyValue(widthName)).toBe('')
  expect(cells[1]!.style.getPropertyValue(widthName)).toBe('')
  expect(getComputedStyle(cells[0]!).minWidth).toBe('auto')
  expect(getComputedStyle(cells[1]!).getPropertyValue(widthName)).toBe('auto')
  expect(roots[0]!.querySelector('[role="cell"]')).toBe(cells[0])
  expect(columnWidthToken.default).toBe(widthDefault)
  expect(columnMinWidthToken.default).toBe(minWidthDefault)
})

test('表面颜色配置通过 Token.set 局部绑定，支持直传、更新与清空恢复', () => {
  const $tableSurfaceColor = createState<string | undefined>(undefined)
  dispose = render(
    () => (
      <>
        <Database data={[{ name: '甲', value: '内容' }]} tableSettings={{ $tableSurfaceColor }} />
        <Database data={[{ name: '乙' }]} tableSettings={{ $tableSurfaceColor: "#f0e5d5" }} />
      </>
    ),
    host,
  )
  const roots = host.querySelectorAll<HTMLElement>('.Table')
  const header = roots[0]!.querySelector('[role="columnheader"]')!
  const otherHeader = roots[1]!.querySelector('[role="columnheader"]')!
  const cells = roots[0]!.querySelectorAll('[role="cell"]')
  const overlay = (element: Element) => getComputedStyle(element, '::before').backgroundColor
  const surfaceName = cssTokenName('table-surface-color')

  // 默认引用随主题变化，两张表的实例覆盖分别写在自己的根元素上。
  document.documentElement.setAttribute('data-theme', 'light')
  const $defaultLight = overlay(header)
  expect(roots[0]!.style.getPropertyValue(surfaceName)).toBe('')
  expect(roots[1]!.style.getPropertyValue(surfaceName)).toBe('#f0e5d5')
  const $customColor = overlay(otherHeader)
  expect($customColor).not.toBe($defaultLight)
  document.documentElement.setAttribute('data-theme', 'dark')
  const $defaultDark = overlay(header)
  expect($defaultDark).not.toBe($defaultLight)
  expect(overlay(otherHeader)).toBe($customColor)

  // 修改第一张表的配置只更新它的行内变量，表头和首列共同消费这个值。
  $tableSurfaceColor.set('#f0e5d5')
  flush()
  expect(roots[0]!.style.getPropertyValue(surfaceName)).toBe('#f0e5d5')
  expect(overlay(header)).toBe($customColor)
  expect(overlay(cells[0]!)).toBe($customColor)
  expect(getComputedStyle(cells[1]!).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  $tableSurfaceColor.set('#dce9f2')
  flush()
  expect(overlay(header)).not.toBe($customColor)
  expect(overlay(otherHeader)).toBe($customColor)

  // 清空实例覆盖后恢复共享默认引用，另一张表继续使用自己的颜色。
  $tableSurfaceColor.set(undefined)
  flush()
  expect(roots[0]!.style.getPropertyValue(surfaceName)).toBe('')
  expect(overlay(header)).toBe($defaultDark)
  expect(overlay(otherHeader)).toBe($customColor)
  document.documentElement.setAttribute('data-theme', 'light')
  expect(overlay(header)).toBe($defaultLight)
})

test('Table 与内部表头、正文格分别消费自身 Token，吸附阴影接受局部覆盖', async () => {
  host.style.width = '220px'
  const $headerStyleConfig = createState<{ $headerLayer: number; $headerShadow: string } | undefined>({
    $headerLayer: 7,
    $headerShadow: '0px 5px 8px rgb(12 34 56)',
  })
  dispose = render(
    () => (
      <Database
        data={Array.from({ length: 12 }, (_, index) => ({ name: `行${index}`, value: index }))}
        tableSettings={{
          $stickyHeader: true,
          $stickyFirstColumn: true,
          $maxHeight: "120px",
          $columnWidths: { name: '200px', value: '200px' },
          $tableCellPadding: "4px",
          $tableCellFontSize: "18px",
          $headerStyleConfig,
          $cellStyleConfig: { $bodyColor: '#ddffaa', $weight: '600', $firstShadow: '5px 0px 8px rgb(56 34 12)' },
        }}
      />
    ),
    host,
  )
  const root = host.querySelector<HTMLElement>('.Table')!
  const header = root.querySelector<HTMLElement>('[role="columnheader"]')!
  const cell = root.querySelector<HTMLElement>('[role="cell"]')!
  expect(header.classList.contains('TableHeader')).toBe(true)
  expect(cell.classList.contains('TableCell')).toBe(true)
  expect(getComputedStyle(cell).padding).toBe('4px')
  expect(getComputedStyle(cell).fontSize).toBe('18px')
  expect(getComputedStyle(cell).backgroundColor).toBe('rgb(221, 255, 170)')
  expect(getComputedStyle(cell).fontWeight).toBe('600')
  expect(getComputedStyle(header).zIndex).toBe('7')
  expect(getComputedStyle(header, '::after').opacity).toBe('0')
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  root.scrollTop = 80
  root.scrollLeft = 80
  expect(root.scrollTop).toBeGreaterThan(0)
  expect(root.scrollLeft).toBeGreaterThan(0)
  await expect.poll(() => getComputedStyle(header, '::after').opacity).toBe('1')
  await expect.poll(() => getComputedStyle(cell, '::after').opacity).toBe('1')
  expect(getComputedStyle(header, '::after').boxShadow).toBe('rgb(12, 34, 56) 0px 5px 8px 0px')
  expect(getComputedStyle(cell, '::after').boxShadow).toBe('rgb(56, 34, 12) 5px 0px 8px 0px')
  $headerStyleConfig.set({ $headerLayer: 8, $headerShadow: 'none' })
  flush()
  expect(getComputedStyle(header).zIndex).toBe('8')
  expect(getComputedStyle(header, '::after').boxShadow).toBe('none')
  $headerStyleConfig.set(undefined)
  flush()
  expect(getComputedStyle(header).zIndex).toBe('3')
})

test('表头和首列可随配置固定并恢复，首列保留强度着色', async () => {
  const $sticky = createState(false)
  host.style.width = '220px'
  dispose = render(
    () => (
      <Database
        data={Array.from({ length: 12 }, (_, index) => ({ name: `行${index}`, amount: index }))}
        tableSettings={{
          $stickyHeader: $sticky,
          $stickyFirstColumn: $sticky,
          $maxHeight: "120px",
          $columnMinWidths: { name: 160, amount: 160 },
          $headerTop: '0px',
          $firstLeft: '0px',
          $compact: true,
        }}
        cellIntensity={{ name: () => 1 }}
      />
    ),
    host,
  )
  const root = host.querySelector<HTMLElement>('.Table')!
  const corner = root.querySelector<HTMLElement>('[role="columnheader"]')!
  const first = root.querySelector<HTMLElement>('[role="cell"]')!
  expect(getComputedStyle(corner).position).toBe('relative')
  expect(getComputedStyle(first).position).toBe('relative')
  expect(getComputedStyle(first).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(first, '::before').backgroundImage).toContain('0.27')
  /** 未启用固定也保留相同表面蒙层及模糊。 */
  const surface = getComputedStyle(first, '::before').backgroundColor
  expect(getComputedStyle(first, '::before').backdropFilter).toBe('blur(6px)')
  $sticky.set(true)
  flush()
  root.scrollTop = 70
  root.scrollLeft = 80
  const rootRect = root.getBoundingClientRect()
  expect(root.scrollTop).toBeGreaterThan(0)
  expect(root.scrollLeft).toBeGreaterThan(0)
  expect(getComputedStyle(corner).position).toBe('sticky')
  expect(getComputedStyle(first).position).toBe('sticky')
  expect(Math.abs(corner.getBoundingClientRect().top - rootRect.top)).toBeLessThan(2)
  expect(Math.abs(corner.getBoundingClientRect().left - rootRect.left)).toBeLessThan(2)
  expect(Math.abs(first.getBoundingClientRect().left - rootRect.left)).toBeLessThan(2)
  expect(getComputedStyle(first, '::before').backgroundImage).toContain('0.27')
  $sticky.set(false)
  flush()
  expect(getComputedStyle(corner).position).toBe('relative')
  expect(getComputedStyle(first).position).toBe('relative')
  expect(getComputedStyle(first, '::before').backgroundColor).toBe(surface)
  expect(getComputedStyle(first, '::before').backdropFilter).toBe('blur(6px)')
  expect(root.scrollTop).toBeGreaterThan(0)
  expect(root.scrollLeft).toBeGreaterThan(0)
  expect(getComputedStyle(corner).top).toBe('0px')
  expect(getComputedStyle(first).left).toBe('0px')
  await expect.poll(() => [first, corner].map(cell => {
    const { opacity, visibility } = getComputedStyle(cell, '::after')
    return [opacity, visibility]
  })).toEqual([['1', 'hidden'], ['1', 'hidden']])
})

test('可选列受控选择并保留普通单元格和键盘点击', () => {
  const selection = createState<{ rowIndex: number; columnKey: 'amount' } | undefined>(undefined)
  const columns = createState<'amount'[]>([])
  const onSelect = vi.fn((cell: { row: { name: string; amount: number }; rowIndex: number; columnKey: 'amount' }) =>
    selection.set({ rowIndex: cell.rowIndex, columnKey: cell.columnKey }),
  )
  dispose = render(
    () => (
      <Database
        data={[{ name: '甲', amount: 2 }]}
        selectableColumns={columns}
        cellSelection={selection}
        onCellSelect={onSelect}
        cellAriaLabel={{ amount: row => `查看${row.name}` }}
      />
    ),
    host,
  )
  const [ordinary, amount] = host.querySelectorAll<HTMLElement>('[role="cell"]')
  expect(amount!.hasAttribute('tabindex')).toBe(false)
  columns.set(['amount'])
  flush()
  expect(ordinary!.hasAttribute('tabindex')).toBe(false)
  const selectable = host.querySelectorAll<HTMLElement>('[role="cell"]')[1]!
  expect(selectable.getAttribute('aria-label')).toBe('查看甲')
  expect(selectable.getAttribute('aria-current')).toBe('false')
  selectable.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }))
  flush()
  expect(onSelect).toHaveBeenCalledWith({ row: { name: '甲', amount: 2 }, rowIndex: 0, columnKey: 'amount' })
  expect(selectable.getAttribute('aria-current')).toBe('true')
  columns.set([])
  flush()
  const disabled = host.querySelectorAll<HTMLElement>('[role="cell"]')[1]!
  expect(disabled.tabIndex).toBe(-1)
  // 禁用只撤回交互，单元格仍挂载选择插件。
  expect(disabled.getAttribute('data-plugin')).toBe('table-cell-selection')
  expect(disabled.hasAttribute('aria-label')).toBe(false)
  expect(disabled.hasAttribute('aria-current')).toBe(false)
  disabled.click()
  expect(onSelect).toHaveBeenCalledTimes(1)
})

test('原生吸附仅在真实滚动后出现方向阴影并在返回时消失', async () => {
  host.style.width = '220px'
  dispose = render(
    () => (
      <Database
        data={Array.from({ length: 12 }, (_, n) => ({ name: `行${n}`, amount: n }))}
        tableSettings={{
          $stickyHeader: true,
          $stickyFirstColumn: true,
          $maxHeight: "120px",
          $columnMinWidths: { name: 160, amount: 160 },
          $headerStyleConfig: { $headerShadow: '0 3px 5px red', $firstShadow: '3px 0 5px blue' },
          $cellStyleConfig: { $firstShadow: 'inset -3px 0 5px green' },
        }}
      />
    ),
    host,
  )
  const root = host.querySelector<HTMLElement>('.Table')!
  const corner = root.querySelector<HTMLElement>('[role="columnheader"]')!
  const first = root.querySelector<HTMLElement>('[role="cell"]')!
  const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  const cornerShadow = corner.querySelector<HTMLElement>('.Table-corner-shadow')!
  const shown = (node: Element, pseudo?: string) => {
    const { boxShadow, opacity, visibility } = getComputedStyle(node, pseudo)
    return boxShadow !== 'none' && Number(opacity) > 0 && visibility === 'visible'
  }
  await frame()
  /** 吸附前后保持同一表面蒙层。 */
  const surface = getComputedStyle(corner, '::before').backgroundColor
  expect(surface).not.toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(corner, '::after').height).toBe('1px')
  expect(getComputedStyle(first, '::before').width).toBe(getComputedStyle(first).width)
  expect(getComputedStyle(corner, '::before').backdropFilter).toBe('blur(6px)')
  expect(getComputedStyle(corner, '::before').backgroundColor).toBe(surface)
  expect(getComputedStyle(first, '::before').backgroundColor).toBe(surface)
  expect(root.querySelectorAll('.Table-corner-shadow')).toHaveLength(1)
  expect(cornerShadow.getAttribute('aria-hidden')).toBe('true')
  expect(getComputedStyle(corner, '::after').transition).toBe('opacity 0.18s ease-out, visibility 0s 0.18s')
  expect(getComputedStyle(cornerShadow).transition).toBe('opacity 0.48s ease-out, visibility 0s 0.48s')
  expect(getComputedStyle(first, '::after').transition).toBe('opacity 0.48s ease-out, visibility 0s 0.48s')
  expect(getComputedStyle(corner, '::after').boxShadow).toContain('rgb(255, 0, 0)')
  expect(getComputedStyle(cornerShadow).boxShadow).toContain('rgb(0, 0, 255)')
  expect(getComputedStyle(first, '::after').boxShadow).toMatch(/rgb\(0, 128, 0\).*inset/)
  expect(cornerShadow.getBoundingClientRect().width).toBeCloseTo(corner.clientWidth, 0)
  expect(getComputedStyle(first, '::after').width).toBe(getComputedStyle(first, '::before').width)
  expect(shown(corner, '::after')).toBe(false)
  expect(shown(cornerShadow)).toBe(false)
  expect(shown(first, '::after')).toBe(false)
  root.scrollLeft = 80
  await frame()
  expect(shown(corner, '::after')).toBe(false)
  await expect.poll(() => shown(cornerShadow) && shown(first, '::after')).toBe(true)
  const cornerBounds = corner.getBoundingClientRect()
  expect(document.elementFromPoint(cornerBounds.left + 5, cornerBounds.top + 5)?.closest('[role="columnheader"]')).toBe(corner)
  expect(getComputedStyle(corner, '::before').backdropFilter).toBe('blur(6px)')
  expect(getComputedStyle(corner, '::before').backgroundColor).toBe(surface)
  expect(getComputedStyle(first, '::before').backgroundColor).toBe(surface)
  root.scrollLeft = 0
  root.scrollTop = 70
  await frame()
  expect(getComputedStyle(cornerShadow).visibility).toBe('visible')
  await expect.poll(() => shown(cornerShadow) || shown(first, '::after')).toBe(false)
  expect(shown(corner, '::after')).toBe(true)
  expect(getComputedStyle(corner, '::before').backdropFilter).toBe('blur(6px)')
  expect(getComputedStyle(first, '::before').backdropFilter).toBe('blur(6px)')
  root.scrollLeft = 80
  await frame()
  await expect.poll(() => shown(cornerShadow) && shown(first, '::after')).toBe(true)
  expect(shown(corner, '::after')).toBe(true)
  root.scrollTop = 0
  root.scrollLeft = 0
  await frame()
  expect(getComputedStyle(corner, '::before').backgroundColor).toBe(surface)
  expect(getComputedStyle(first, '::before').backgroundColor).toBe(surface)
  await expect.poll(() => shown(corner, '::after') || shown(cornerShadow) || shown(first, '::after')).toBe(false)
  expect(getComputedStyle(corner, '::before').backdropFilter).toBe('blur(6px)')
  expect(getComputedStyle(first, '::before').backdropFilter).toBe('blur(6px)')
})

test('自定义吸附偏移使用实际格子的边缘，局部覆盖不跟随表格原点', async () => {
  host.style.width = '220px'
  dispose = render(() => (
    <Database
      data={Array.from({ length: 12 }, (_, row) => ({ name: `行${row}`, amount: row }))}
      tableSettings={{
        $stickyHeader: true,
        $stickyFirstColumn: true,
        $maxHeight: '120px',
        $columnMinWidths: { name: 160, amount: 160 },
        $headerTop: '15px',
        $firstLeft: '15px',
        $cellStyleConfig: { $bodyLeft: '-12px' },
      }}
    />
  ), host)
  const root = host.querySelector<HTMLElement>('.Table')!
  const corner = root.querySelector<HTMLElement>('[role="columnheader"]')!
  const cornerShadow = corner.querySelector<HTMLElement>('.Table-corner-shadow')!
  const first = root.querySelector<HTMLElement>('[role="cell"]')!
  await expect.poll(() => [
    getComputedStyle(corner, '::after').opacity,
    getComputedStyle(cornerShadow).opacity,
    getComputedStyle(first, '::after').visibility,
  ]).toEqual(['1', '1', 'hidden'])
  root.scrollLeft = 40
  await expect.poll(() => getComputedStyle(first, '::after').opacity).toBe('1')
  expect(getComputedStyle(first, '::after').visibility).toBe('visible')
  root.scrollLeft = 5
  expect(root.scrollLeft).toBe(5)
  await expect.poll(() => getComputedStyle(first, '::after').opacity).toBe('0')
  expect(getComputedStyle(first, '::after').visibility).toBe('hidden')
  expect(getComputedStyle(cornerShadow).visibility).toBe('visible')
})

test.each([false, true])('短内容按需占宽并保留最小宽度，收窄容器时固定列保持宽度（虚拟 %s）', async virtual => {
  host.style.width = '600px'
  /** 本测试的稳定虚拟身份。 */
  const key = crypto.randomUUID()
  dispose = render(
    () => (
      <Database
        data={[{ name: '甲', value: '短内容' }]}
        keys={['name', 'value']}
        rowKey={row => row.name}
        tableSettings={{
          $columnWidths: { name: '80px' },
          $columnMinWidths: { value: 120 },
          $maxHeight: "180px",
          virtual: virtual ? { key } : undefined,
        }}
        renderParts={{ tableCell: { value: value => <div>{value}</div> } }}
      />
    ),
    host,
  )
  /** 表格自身视口。 */
  const root = host.querySelector<HTMLElement>('.Table')!
  await expect.poll(() => root.querySelector('.Table-cell[aria-colindex="2"]')).not.toBeNull()
  /** 被业务固定宽度的首列。 */
  const first = root.querySelector<HTMLElement>('.Table-cell[aria-colindex="1"]')!
  /** 短内容列仅需调用方要求的最小阅读宽度。 */
  const value = root.querySelector<HTMLElement>('.Table-cell[aria-colindex="2"]')!
  await expect.poll(() => Math.round(value.getBoundingClientRect().width)).toBe(120)
  expect(Math.round(first.getBoundingClientRect().width)).toBe(80)
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  host.style.width = '220px'
  await expect.poll(() => Math.round(value.getBoundingClientRect().width)).toBe(120)
  expect(root.scrollWidth).toBe(root.clientWidth)
})

test.each([false, true])('列宽档位限制长文本的阅读空间，按列覆盖及清空沿用同一组表头和正文（虚拟 %s）', async virtual => {
  host.style.width = '1000px'
  const defaultWidth = createState<'wide' | 'compact' | undefined>('wide')
  const columnWidth = createState<string | undefined>('compact')
  const description = '可以换行的长段说明文字。'.repeat(12)
  dispose = render(() => (
    <Database
      data={[{ amount: 3, description }]}
      keys={['amount', 'description']}
      rowKey={() => '记录'}
      tableSettings={{
        $defaultColumnWidth: defaultWidth,
        $columnWidths: { description: columnWidth },
        virtual: virtual ? { key: crypto.randomUUID() } : undefined,
      }}
      renderParts={{
        tableHead: { amount: () => '量', description: () => '说明' },
        tableCell: { description: value => <div data-description>{value}</div> },
      }}
    />
  ), host)

  await expect.poll(() => host.querySelectorAll('[role="cell"]').length).toBe(2)
  const [amount, text] = host.querySelectorAll<HTMLElement>('[role="cell"]')
  const heading = host.querySelectorAll<HTMLElement>('[role="columnheader"]')[1]!
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
  const width = () => Math.round(text!.getBoundingClientRect().width)
  await expect.poll(width).toBe(Math.round(8 * rem))
  const paragraph = text!.querySelector<HTMLElement>('[data-description]')!
  await expect.poll(() => text!.offsetHeight).toBeGreaterThanOrEqual(paragraph.offsetHeight)
  const compactHeight = text!.getBoundingClientRect().height
  expect(amount!.getBoundingClientRect().width).toBeLessThan(8 * rem)
  expect(heading.getBoundingClientRect().left).toBe(text!.getBoundingClientRect().left)
  columnWidth.set('auto')
  flush()
  await expect.poll(width).toBe(Math.round(24 * rem))
  columnWidth.set(undefined)
  flush()
  await expect.poll(width).toBe(Math.round(40 * rem))
  await expect.poll(() => text!.getBoundingClientRect().height).toBeLessThan(compactHeight)
  // 取整后的列宽可能在过渡最后一帧之前达标，等待表头和正文实际等宽。
  await expect.poll(() => heading.getBoundingClientRect().width === text!.getBoundingClientRect().width).toBe(true)
  defaultWidth.set(undefined)
  flush()
  await expect.poll(width).toBe(Math.round(24 * rem))
  expect(host.querySelectorAll('[role="cell"]')[1]).toBe(text)
})

test.each([false, true])('自动列为不可压缩的画布和不换行的正文保留完整空间（虚拟 %s）', async virtual => {
  host.style.width = '1000px'
  const singleLine = createState(false)
  dispose = render(() => (
    <Database
      data={[{ plot: '', title: '保留单行阅读的长标题。'.repeat(8) }]}
      keys={['plot', 'title']}
      rowKey={() => '记录'}
      tableSettings={{
        $defaultColumnWidth: "compact",
        $compact: singleLine,
        virtual: virtual ? { key: crypto.randomUUID() } : undefined,
      }}
      renderParts={{ tableCell: {
        plot: () => <canvas width={400} height={20} />,
        title: value => <span data-title>{value}</span>,
      } }}
    />
  ), host)
  const clippedWidth = (selector: string) => {
    const content = host.querySelector<HTMLElement>(selector)!
    const cell = content.closest('[role="cell"]')!
    return content.getBoundingClientRect().right - cell.getBoundingClientRect().right
  }
  await expect.poll(() => host.querySelector('canvas')).not.toBeNull()
  await expect.poll(() => clippedWidth('canvas')).toBeLessThanOrEqual(0)
  singleLine.set(true)
  flush()
  await expect.poll(() => clippedWidth('[data-title]')).toBeLessThanOrEqual(0)
  expect(getComputedStyle(host.querySelector('[data-title]')!).whiteSpace).toBe('nowrap')
})

test('嵌套表格不继承外层单元格的吸附阴影', async () => {
  host.style.width = '200px'
  dispose = render(
    () => (
      <Database
        data={[{ nested: '内表', other: '后列' }]}
        tableSettings={{ $stickyFirstColumn: true, $columnMinWidths: { nested: 240, other: 240 } }}
        renderParts={{
          tableHead: { nested: () => <Database data={[{ value: '表头内表' }]} /> },
          tableCell: { nested: () => <Database data={[{ value: '正文内表' }]} /> },
        }}
      />
    ),
    host,
  )
  const outer = host.querySelector<HTMLElement>('.Table')!
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  outer.scrollLeft = 80
  expect(outer.scrollLeft).toBeGreaterThan(0)
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  const outerCell = outer.querySelector(':scope > .Table-grid > .Table-body > .Table-row > [role="cell"]')!
  const innerCell = outer.querySelector('.Table-body [role="cell"] .Table-body [role="cell"]')!
  const outerCornerShadow = [...outer.querySelectorAll('.Table-corner-shadow')].find(node => node.closest('.Table') === outer)!
  const innerCornerShadow = outer.querySelector('.Table-header .Table .Table-corner-shadow')!
  const outerCorner = outerCornerShadow.closest('[role="columnheader"]')!
  expect(outerCorner.getAttribute('aria-colindex')).toBe('1')
  expect(getComputedStyle(outerCorner).position).toBe('sticky')
  expect(getComputedStyle(outerCorner).left).toBe('0px')
  expect(outerCorner.getBoundingClientRect().left).toBeCloseTo(outer.getBoundingClientRect().left, 1)
  await expect.poll(() => getComputedStyle(outerCell, '::after').opacity).toBe('1')
  await expect.poll(() => getComputedStyle(outerCornerShadow).opacity).toBe('1')
  expect(getComputedStyle(outerCell, '::after').visibility).toBe('visible')
  expect(getComputedStyle(outerCornerShadow).visibility).toBe('visible')
  expect(getComputedStyle(innerCell, '::after').opacity).toBe('0')
  expect(getComputedStyle(innerCornerShadow).opacity).toBe('0')
  expect(getComputedStyle(innerCell, '::after').visibility).toBe('hidden')
  expect(getComputedStyle(innerCornerShadow).visibility).toBe('hidden')
})

test('虚拟行窗口保留绝对行号并在数据缩短后回到有效范围', async () => {
  const rows = createState(Array.from({ length: 50 }, (_, n) => ({ name: `行${n}`, amount: n })))
  const select = vi.fn()
  dispose = render(
    () => (
      <Database
        data={rows}
        rowKey={row => row.name}
        tableSettings={{ $maxHeight: "120px", $cellPadding: "0px", virtual: { key: 'row-shortening-test' } }}
        selectableColumns={['amount']}
        onCellSelect={select}
        renderParts={{
          tableCell: {
            amount: (_value, _key, row, index) => {
              expect(Number.isInteger(index)).toBe(true)
              return `${row.name}:${index}`
            },
          },
        }}
      />
    ),
    host,
  )
  const root = host.querySelector<HTMLElement>('.Table')!
  await expect.poll(() => root.scrollHeight).toBeGreaterThan(root.clientHeight)
  root.scrollTop = root.scrollHeight
  await expect
    .poll(() => host.querySelector('.Table-body .Table-row:not(.Table-spacer):last-of-type [role="cell"]')?.textContent)
    .toBe('行49')
  // 行会先出现首列，再分片挂载第二列；每次按完整行列身份查询目标格。
  const lastCell = () => host.querySelector<HTMLElement>(
    '.Table-body [aria-rowindex="51"] [role="cell"][aria-colindex="2"]',
  )
  await expect.poll(() => lastCell()?.textContent).toBe('行49:49')
  const last = lastCell()!
  last.click()
  expect(select).toHaveBeenCalledWith({ row: { name: '行49', amount: 49 }, rowIndex: 49, columnKey: 'amount' })
  rows.set([
    { name: '短0', amount: 0 },
    { name: '短1', amount: 1 },
    { name: '短2', amount: 2 },
  ])
  flush()
  await expect.poll(() => host.textContent?.includes('短2')).toBe(true)
  expect(root.scrollHeight).toBeLessThan(500)
})

test('虚拟窗口只渲染视口附近内容，关闭后恢复完整渲染', async () => {
  type Row = { amount: number }
  const renderCell = vi.fn((value: number) => `值${value}`)
  let controller!: DatabaseController<Row>
  dispose = render(
    () => (
      <Database
        data={Array.from({ length: 15 }, (_, amount) => ({ amount }))}
        rowKey={row => String(row.amount)}
        tableSettings={{ $maxHeight: "100px", $cellPadding: "0px", virtual: { key: 'content-lazy-test' } }}
        renderParts={{ tableCell: { amount: renderCell } }}
        ref={value => {
          controller = value
        }}
      />
    ),
    host,
  )
  const root = host.querySelector<HTMLElement>('.Table')!
  await expect.poll(() => root.textContent?.includes('值0')).toBe(true)
  expect(renderCell.mock.calls.some(([value]) => value === 14)).toBe(false)
  await expect.poll(() => root.scrollHeight).toBeGreaterThan(root.clientHeight)
  root.scrollTop = root.scrollHeight
  await expect.poll(() => root.textContent?.includes('值14')).toBe(true)
  await expect.poll(() => root.textContent?.includes('值0')).toBe(false)
  controller.props('tableSettings').set(undefined)
  flush()
  await expect.poll(() => root.textContent?.includes('值0')).toBe(true)
})

test('列窗口保留完整滚宽与首列，滚到末列仍交付原始 key', async () => {
  const keys = createState(['name', ...Array.from({ length: 20 }, (_, index) => `c${index}`)])
  const row: Record<string, string> = Object.fromEntries(val(keys).map(key => [key, key]))
  const select = vi.fn()
  let controller!: DatabaseController<Record<string, string>, string>
  host.style.width = '220px'
  dispose = render(
    () => (
      <Database
        data={[row]}
        keys={keys}
        rowKey={row => row.name}
        tableSettings={{ $stickyFirstColumn: true, virtual: { key: 'column-window-test' } }}
        selectableColumns={val(keys).slice(1)}
        onCellSelect={select}
        ref={value => {
          controller = value
        }}
      />
    ),
    host,
  )
  const root = host.querySelector<HTMLElement>('.Table')!
  await expect.poll(() => root.scrollWidth).toBeGreaterThan(root.clientWidth)
  expect(root.querySelectorAll('.Table-header [role="columnheader"]:not(.Table-column-spacer)').length).toBeLessThan(21)
  root.scrollLeft = root.scrollWidth
  await expect.poll(() => root.querySelector('.Table-body [role="cell"]:last-child')?.textContent).toBe('c19')
  expect(root.querySelector('.Table-header [role="columnheader"]:first-child')?.textContent).toBe('name')
  root.querySelector<HTMLElement>('.Table-body [role="cell"]:last-child')!.click()
  expect(select).toHaveBeenCalledWith({ row, rowIndex: 0, columnKey: 'c19' })
  keys.set(['name', 'c0', 'c1'])
  flush()
  await expect
    .poll(() => root.querySelectorAll('.Table-header [role="columnheader"]:not(.Table-column-spacer)').length)
    .toBe(3)
  expect(root.textContent).toContain('c1')
  controller.props('tableSettings').set(undefined)
  flush()
  expect(root.querySelectorAll('.Table-header [role="columnheader"]')).toHaveLength(3)
  expect(getComputedStyle(root.querySelector('[role="table"]')!).display).toBe('grid')
})

test.each([false, true])('动态缩短列时原表与列窗口均可更新（窗口 %s）', async enabled => {
  const keys = createState(['name', ...Array.from({ length: 20 }, (_, index) => `c${index}`)])
  const row: Record<string, string> = Object.fromEntries(val(keys).map(key => [key, key]))
  host.style.width = '220px'
  dispose = render(
    () => (
      <Database
        data={[row]}
        keys={keys}
        selectableColumns={val(keys).slice(1)}
        onCellSelect={() => {}}
        rowKey={row => row.name}
        tableSettings={{ virtual: enabled ? { key: 'column-dynamic-test' } : undefined }}
      />
    ),
    host,
  )
  const root = host.querySelector<HTMLElement>('.Table')!
  root.scrollLeft = root.scrollWidth
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  keys.set(['name', 'c0', 'c1'])
  flush()
  await expect.poll(() => root.textContent?.includes('c1')).toBe(true)
})

test('异步列来源完成时安全退出窗口', async () => {
  const keys = createState(['name', ...Array.from({ length: 20 }, (_, i) => `c${i}`)])
  const row = Object.fromEntries(val(keys).map(key => [key, key]))
  const request = Promise.withResolvers<string[]>()
  host.style.width = '220px'
  dispose = render(
    () => (
      <Database
        data={[row]}
        keys={keys}
        selectableColumns={val(keys).slice(1)}
        onCellSelect={() => {}}
        rowKey={row => row.name}
        tableSettings={{ virtual: { key: 'column-async-test' } }}
      />
    ),
    host,
  )
  const root = host.querySelector<HTMLElement>('.Table')!
  root.scrollLeft = root.scrollWidth
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  keys.set(request.promise)
  flush()
  request.resolve(['name', 'c0', 'c1'])
  await keys
  flush()
  await expect.poll(() => root.textContent?.includes('c1')).toBe(true)
})

test('同 key 切换选择资格时保留单元格节点', async () => {
  const selectable = createState<string[]>(['value'])
  const other = { name: 'other', value: 'c' }
  const data = createState([{ name: 'a', value: 'b' }, other])
  const select = vi.fn()
  const added = vi.spyOn(EventTarget.prototype, 'addEventListener')
  const removed = vi.spyOn(EventTarget.prototype, 'removeEventListener')
  try {
    dispose = render(
      () => (
        <Database
          data={data}
          keys={['name', 'value']}
          selectableColumns={selectable}
          onCellSelect={select}
          rowKey={row => row.name}
          tableSettings={{ virtual: { key: 'selection-toggle-test' } }}
        />
      ),
      host,
    )
    await expect.poll(() => host.querySelector('.Table-body [role="cell"]:last-child')?.textContent).toBe('b')
    const cell = host.querySelector<HTMLElement>('.Table-body [role="cell"]:last-child')!
    /** 实际注册与解绑也要随资格变化，不能只是回调内部忽略点击。 */
    const activationCalls = (calls: { 0: string }[], contexts: unknown[]) => calls.filter((call, index) =>
      contexts[index] === cell && (call[0] === 'click' || call[0] === 'keyup')).length
    const activeListeners = () => activationCalls(added.mock.calls, added.mock.contexts) - activationCalls(removed.mock.calls, removed.mock.contexts)
    expect(cell.tabIndex).toBe(0)
    expect(activeListeners()).toBe(2)
    for (const key of ['Enter', ' ']) cell.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }))
    expect(select).toHaveBeenCalledTimes(2)

    selectable.set([])
    flush()
    await expect.poll(() => cell.tabIndex).toBeLessThan(0)
    expect(activeListeners()).toBe(0)
    expect(host.querySelector('.Table-body [role="cell"]:last-child')).toBe(cell)
    cell.click()
    for (const key of ['Enter', ' ']) cell.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }))
    expect(cell.getAttribute('data-plugin')).toBe('table-cell-selection')
    expect(select).toHaveBeenCalledTimes(2)

    const latest = { name: 'a', value: '更新' }
    data.set([other, latest])
    selectable.set(['value'])
    flush()
    await expect.poll(() => cell.tabIndex).toBe(0)
    await expect.poll(() => cell.textContent).toBe('更新')
    expect([...host.querySelectorAll('.Table-body [role="cell"]')]).toContain(cell)
    expect(activeListeners()).toBe(2)
    cell.click()
    expect(select).toHaveBeenCalledTimes(3)
    expect(select).toHaveBeenLastCalledWith({ row: latest, rowIndex: 1, columnKey: 'value' })
  } finally {
    added.mockRestore()
    removed.mockRestore()
  }
})

test.each([false, true])('首列重排保留同 key 节点（窗口 %s）', async enabled => {
  const keys = createState(['a', 'b'])
  dispose = render(
    () => (
      <Database
        data={[{ a: 'a', b: 'b' }]}
        keys={keys}
        rowKey={row => row.a}
        tableSettings={{ virtual: enabled ? { key: 'column-reorder-test' } : undefined }}
      />
    ),
    host,
  )
  await expect.poll(() => host.querySelectorAll('.Table-body [role="cell"]').length).toBe(2)
  const headers = [...host.querySelectorAll('.Table-header [role="columnheader"]')]
  const cells = [...host.querySelectorAll('.Table-body [role="cell"]')]
  expect(host.querySelector('.Table-corner-shadow')?.closest('[role="columnheader"]')).toBe(headers[0])
  keys.set(['b', 'a'])
  flush()
  await expect.poll(() => host.querySelector('.Table-body [role="cell"]')?.textContent).toBe('b')
  expect([...host.querySelectorAll('.Table-header [role="columnheader"]')]).toEqual([headers[1], headers[0]])
  expect([...host.querySelectorAll('.Table-body [role="cell"]')]).toEqual([cells[1], cells[0]])
  const shadows = host.querySelectorAll('.Table-corner-shadow')
  expect(shadows).toHaveLength(1)
  expect(shadows[0].closest('[role="columnheader"]')).toBe(headers[1])
})

test('非固定首列的列窗口保留横向滚动后左侧可见列', async () => {
  host.style.width = '220px'
  const keys = ['name', ...Array.from({ length: 10 }, (_, i) => `c${i}`)]
  const row = Object.fromEntries(keys.map(key => [key, key]))
  dispose = render(
    () => <Database data={[row]} keys={keys} rowKey={row => row.name}
        tableSettings={{ virtual: { key: 'nonsticky-test' } }} />,
    host,
  )
  const root = host.querySelector<HTMLElement>('.Table')!
  root.scrollLeft = 250
  await expect
    .poll(() =>
      [...root.querySelectorAll('.Table-body [role="cell"]:not(.Table-column-spacer)')].map(cell => cell.textContent),
    )
    .toContain('c1')
})
