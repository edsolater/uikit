/**
 * Table 原始记录与列显示契约的浏览器验收。
 *
 * 检查合成列、动态来源、行号、提示与实际单元格样式。
 *
 * 保证应用使用公开输入即可替换自己的表格结构。
 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createState, flush, render, val, type Val } from '@/foundation'
import { cssRoot } from '@/style-system'
import { cssTokenName } from '@/style-system/token/css'
import { Table } from './Table'
import type { TableController, TableProps } from './Table.prop'
import { tableColumnWidth, tableColumnMinWidth } from './Table.style'
import { RecordTableExample } from './examples/record-table'
import '@/css/all-base.css'

let host: HTMLElement
let style: HTMLStyleElement
let dispose: (() => void) | undefined
beforeEach(() => {
  host = document.body.appendChild(document.createElement('div'))
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
})
afterEach(() => {
  dispose?.()
  host.remove()
  style.remove()
})

test('替换或清空渲染器更新原表头和单元格，不重建行列', () => {
  type Row = { name: string }
  const row: Row = { name: '甲' }
  const originalHeading = vi.fn(() => '原表头')
  const nextHeading = vi.fn((key: string) => `新表头：${key}`)
  let controller!: TableController<Row>
  dispose = render(
    () => (
      <Table
        data={[row]}
        renderParts={{
          tableHead: { name: originalHeading },
          tableCell: { name: value => `原内容：${value}` },
        }}
        ref={current => {
          controller = current
        }}
      />
    ),
    host,
  )
  const heading = host.querySelector('th')!
  const bodyRow = host.querySelector('tbody tr')!
  const cell = bodyRow.querySelector('td')!
  expect(heading.textContent).toBe('原表头')
  expect(cell.textContent).toBe('原内容：甲')

  controller.props.renderParts.set({
    tableHead: { name: nextHeading },
    tableCell: {
      name: (value, key, original, index) =>
        `${key}:${value}:${original === row}:${index}`,
    },
  })
  flush()
  expect(host.querySelector('th')).toBe(heading)
  expect(host.querySelector('tbody tr')).toBe(bodyRow)
  expect(host.querySelector('td')).toBe(cell)
  expect(heading.textContent).toBe('新表头：name')
  expect(cell.textContent).toBe('name:甲:true:0')

  controller.props.renderParts.set(undefined)
  flush()
  expect(host.querySelector('th')).toBe(heading)
  expect(host.querySelector('td')).toBe(cell)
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
  const keys = createState<('summary' | 'name' | 'ratio')[]>([
    'summary',
    'ratio',
    'name',
  ])
  const compact = createState(true)
  dispose = render(
    () => (
      <Table
        data={rows}
        keys={keys}
        $columnMinWidths={{ summary: 240 }}
        $compact={compact}

        cellTitle={{ summary: (row, index) => `${row.detail.owner}:${index}` }}
        cellIntensity={{ ratio: row => row.ratio }}
        renderParts={{
          tableHead: {
            summary: () => '摘要',
            ratio: () => '比例',
            name: () => '名称',
          },
          tableCell: {
            summary: (value, key, row, index) => (
              <span>{`${key}:${String(value)}:${index}:${row.detail.owner}`}</span>
            ),
            name: (value, key) => `${key}:${value.toUpperCase()}`,
            ratio: value => (value === null ? '无比例' : `${value * 100}%`),
          },
        }}
      />
    ),
    host,
  )
  expect(
    [...host.querySelectorAll('th')].map(cell => cell.textContent),
  ).toEqual(['摘要', '比例', '名称'])
  expect(host.querySelectorAll('tbody tr')).toHaveLength(0)
  rows.set([first, second])
  flush()
  const cells = host.querySelectorAll<HTMLTableCellElement>(
    'tbody tr:first-child td',
  )
  expect(cells[0]!.textContent).toBe('summary:undefined:0:小林')
  expect(cells[0]!.title).toBe('小林:0')
  expect(getComputedStyle(cells[0]!).minWidth).toBe('240px')
  expect(getComputedStyle(cells[0]!).whiteSpace).toBe('nowrap')
  expect(getComputedStyle(cells[0]!).fontSize).toBe('13px')
  expect(getComputedStyle(cells[0]!).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(cells[1]!).backgroundColor).toMatch(
    /(?:\/ 0\.04|, 0\.04)\)$/,
  )
  expect(
    getComputedStyle(host.querySelectorAll('tbody tr')[1]!.children[1]!)
      .backgroundColor,
  ).toMatch(/(?:\/ 0\.27|, 0\.27)\)$/)
  const lightSurface = getComputedStyle(
    host.querySelector('table')!,
  ).backgroundColor
  const lightForeground = getComputedStyle(cells[0]!).color
  const lightIntensity = getComputedStyle(cells[1]!).backgroundColor
  const previousTheme = document.documentElement.getAttribute('data-theme')
  document.documentElement.setAttribute('data-theme', 'dark')
  expect(
    getComputedStyle(host.querySelector('table')!).backgroundColor,
  ).not.toBe(lightSurface)
  expect(getComputedStyle(cells[0]!).color).not.toBe(lightForeground)
  expect(getComputedStyle(cells[1]!).backgroundColor).not.toBe(lightIntensity)
  expect(getComputedStyle(cells[1]!).color).not.toBe(
    getComputedStyle(host.querySelector('table')!).backgroundColor,
  )
  if (previousTheme === null)
    document.documentElement.removeAttribute('data-theme')
  else document.documentElement.setAttribute('data-theme', previousTheme)
  rows.set([second, first])
  compact.set(false)
  flush()
  expect(host.querySelector('tbody td')!.textContent).toBe(
    'summary:undefined:0:小陈',
  )
  expect(host.querySelector<HTMLTableCellElement>('tbody td')!.title).toBe(
    '小陈:0',
  )
  expect(getComputedStyle(host.querySelector('tbody td')!).whiteSpace).toBe(
    'normal',
  )
  keys.set(['name'])
  flush()
  expect(host.querySelectorAll('th')).toHaveLength(1)
  expect(host.querySelector('tbody td')!.textContent).toBe('name:乙')
})

test.each([false, true])('列来源在启用ref=%s时持续更新，清空后回到首行字段', withRef => {
  type Row = { name: string; ratio: number }
  const keys = createState<(keyof Row)[] | undefined>(['name'])
  dispose = render(
    () => (
      <Table
        data={[{ name: '甲', ratio: 0.5 }]}
        keys={val(keys)}
        ref={withRef ? () => {} : undefined}
      />
    ),
    host,
  )
  expect([...host.querySelectorAll('th')].map(cell => cell.textContent)).toEqual(['name'])
  expect([...host.querySelectorAll('td')].map(cell => cell.textContent)).toEqual(['甲'])

  keys.set(['ratio'])
  flush()
  expect([...host.querySelectorAll('th')].map(cell => cell.textContent)).toEqual(['ratio'])
  expect([...host.querySelectorAll('td')].map(cell => cell.textContent)).toEqual(['0.5'])

  keys.set(undefined)
  flush()
  expect([...host.querySelectorAll('th')].map(cell => cell.textContent)).toEqual(['name', 'ratio'])
  expect([...host.querySelectorAll('td')].map(cell => cell.textContent)).toEqual(['甲', '0.5'])
})

test('可选单元格提示未提供或清空时没有原生title，提示随原始行和索引更新', () => {
  const rows = createState([
    { name: '甲', p95: 0.499 },
    { name: '乙', p95: 0.5 },
  ])
  const hint = createState<string | undefined>(undefined)
  dispose = render(
    () => (
      <Table
        data={rows}
        keys={['p95', 'summary']}
        cellTitle={{
          summary: (row, index) =>
            val(hint) === undefined
              ? undefined
              : `${val(hint)}:${row.name}:${index}`,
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
  expect(
    [...host.querySelectorAll('td')].every(cell => !cell.hasAttribute('title')),
  ).toBe(true)
  hint.set('说明')
  flush()
  expect(host.querySelectorAll('td')[1]!.getAttribute('title')).toBe(
    '说明:甲:0',
  )
  expect(host.querySelector('td')!.hasAttribute('title')).toBe(false)
  rows.set([
    { name: '乙', p95: 0.5 },
    { name: '甲', p95: 0.499 },
  ])
  flush()
  expect(host.querySelectorAll('td')[1]!.getAttribute('title')).toBe(
    '说明:乙:0',
  )
  hint.set(undefined)
  flush()
  expect(
    [...host.querySelectorAll('td')].every(cell => !cell.hasAttribute('title')),
  ).toBe(true)
})

test('默认列来自当前首行，示例实际呈现普通与合成列内容', () => {
  dispose = render(
    () => (
      <Table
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
  expect(
    [...host.querySelectorAll('td')].map(cell => cell.textContent),
  ).toEqual(['共同:0', '新增:1'])
  dispose()
  const rows = createState([{ first: '初始' }])
  dispose = render(() => <Table data={rows} />, host)
  expect(host.querySelector('th')!.textContent).toBe('first')
  rows.set([{ first: '更新' }])
  flush()
  expect(host.querySelector('td')!.textContent).toBe('更新')
  dispose()
  dispose = render(
    () => (
      <Table
        data={[{ nested: '外表' }]}
        $columnMinWidths={{ nested: 240 }}
        renderParts={{
          tableCell: { nested: () => <Table data={[{ value: '内表' }]} /> },
        }}
      />
    ),
    host,
  )
  expect(getComputedStyle(host.querySelector('td td')!).minWidth).toBe('0px')
  dispose()
  dispose = render(() => <RecordTableExample />, host)
  expect(host.querySelectorAll('table')).toHaveLength(3)
  expect(host.textContent).toContain('1. 接口整理 · 小林')
  expect(host.textContent).toContain('50%')
  flush()
  const exampleCell = host.querySelector<HTMLElement>('[aria-label="查看项目 1的进度"]')!
  exampleCell.click()
  flush()
  expect(host.textContent).toContain('已选择项目 1')
})

test('统一配置按列绑定动态宽度，清空恢复根默认且保持原表头与单元格', () => {
  type Row = { name: string; ratio: number }
  const nameWidth = createState<string | undefined>('180px')
  const ratioWidth = createState('90px')
  const minWidth = createState<number | undefined>(80)
  const compact = createState(true)
  const config = createState<Val<TableProps<Row>['$styleConfig']>>({
    $compact: compact,
    $columnWidths: { name: nameWidth, ratio: ratioWidth },
    $columnMinWidths: { name: minWidth, ratio: 40 },
  })
  let controller!: TableController<Row>
  dispose = render(
    () => (
      <>
        <Table
          data={[{ name: '甲', ratio: 0.5 }]}
          $styleConfig={config}
          ref={current => {
            controller = current
          }}
        />
        <Table data={[{ name: '默认', ratio: 0 }]} />
      </>
    ),
    host,
  )
  const roots = host.querySelectorAll<HTMLElement>('.Table')
  const heads = roots[0]!.querySelectorAll<HTMLTableCellElement>('th')
  const cells = roots[0]!.querySelectorAll<HTMLTableCellElement>('td')
  const defaultCell = roots[1]!.querySelector('td')!
  const widthName = cssTokenName(tableColumnWidth)
  const minWidthName = cssTokenName(tableColumnMinWidth)
  const widthDefault = tableColumnWidth.default
  const minWidthDefault = tableColumnMinWidth.default

  expect(getComputedStyle(heads[0]!).getPropertyValue(widthName)).toBe('180px')
  expect(getComputedStyle(cells[0]!).getPropertyValue(widthName)).toBe('180px')
  expect(getComputedStyle(cells[1]!).getPropertyValue(widthName)).toBe('90px')
  expect(getComputedStyle(cells[0]!).minWidth).toBe('80px')
  expect(getComputedStyle(cells[1]!).minWidth).toBe('40px')
  expect(getComputedStyle(cells[0]!).whiteSpace).toBe('nowrap')
  expect(getComputedStyle(defaultCell).minWidth).toBe('0px')
  expect(defaultCell.style.length).toBe(0)

  nameWidth.set('220px')
  minWidth.set(110)
  compact.set(false)
  flush()
  expect(roots[0]!.querySelector('th')).toBe(heads[0])
  expect(roots[0]!.querySelector('td')).toBe(cells[0])
  expect(getComputedStyle(heads[0]!).getPropertyValue(widthName)).toBe('220px')
  expect(getComputedStyle(cells[0]!).getPropertyValue(widthName)).toBe('220px')
  expect(getComputedStyle(cells[1]!).getPropertyValue(widthName)).toBe('90px')
  expect(getComputedStyle(cells[0]!).minWidth).toBe('110px')
  expect(getComputedStyle(cells[0]!).whiteSpace).toBe('normal')

  config.set({ $columnWidths: { ratio: '130px' } })
  flush()
  expect(cells[0]!.style.getPropertyValue(widthName)).toBe('')
  expect(cells[0]!.style.getPropertyValue(minWidthName)).toBe('')
  expect(getComputedStyle(cells[0]!).getPropertyValue(widthName)).toBe('auto')
  expect(getComputedStyle(cells[1]!).getPropertyValue(widthName)).toBe('130px')

  controller.props.$styleConfig.set({
    $columnWidths: { name: '75px' },
    $columnMinWidths: { name: 55 },
  })
  flush()
  expect(getComputedStyle(cells[0]!).getPropertyValue(widthName)).toBe('75px')
  expect(getComputedStyle(cells[0]!).minWidth).toBe('55px')
  controller.props.$styleConfig.set(undefined)
  flush()
  expect(cells[0]!.style.length).toBe(0)
  expect(cells[1]!.style.length).toBe(0)
  expect(getComputedStyle(cells[0]!).minWidth).toBe('0px')
  expect(getComputedStyle(cells[1]!).getPropertyValue(widthName)).toBe('auto')
  expect(roots[0]!.querySelector('td')).toBe(cells[0])
  expect(tableColumnWidth.default).toBe(widthDefault)
  expect(tableColumnMinWidth.default).toBe(minWidthDefault)
})

test('表头和首列可随配置固定并恢复，首列保留强度着色', () => {
  const sticky = createState(false)
  host.style.width = '220px'
  dispose = render(() => <Table
    data={Array.from({ length: 12 }, (_, index) => ({ name: `行${index}`, amount: index }))}
    $stickyHeader={sticky} $stickyFirstColumn={sticky} $maxHeight="120px"
    $columnMinWidths={{ name: 160, amount: 160 }} $compact
    cellIntensity={{ name: () => 1 }}
  />, host)
  const root = host.querySelector<HTMLElement>('.Table')!
  const corner = root.querySelector<HTMLElement>('th')!
  const first = root.querySelector<HTMLElement>('td')!
  expect(getComputedStyle(corner).position).toBe('static')
  expect(getComputedStyle(first).position).toBe('static')
  expect(getComputedStyle(first).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(first).backgroundImage).toContain('0.27')
  sticky.set(true)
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
  expect(getComputedStyle(first).backgroundImage).toContain('0.27')
  sticky.set(false)
  flush()
  expect(getComputedStyle(corner).position).toBe('static')
  expect(getComputedStyle(first).position).toBe('static')
})

test('可选列受控选择并保留普通单元格和键盘点击', () => {
  const selection = createState<{ rowIndex: number; columnKey: 'amount' } | undefined>(undefined)
  const columns = createState<('amount')[]>([])
  const onSelect = vi.fn((cell: { row: { name: string; amount: number }; rowIndex: number; columnKey: 'amount' }) =>
    selection.set({ rowIndex: cell.rowIndex, columnKey: cell.columnKey }))
  dispose = render(() => <Table data={[{ name: '甲', amount: 2 }]}
    selectableColumns={columns} cellSelection={selection} onCellSelect={onSelect}
    cellAriaLabel={{ amount: row => `查看${row.name}` }} />, host)
  const [ordinary, amount] = host.querySelectorAll<HTMLTableCellElement>('td')
  expect(amount!.hasAttribute('tabindex')).toBe(false)
  columns.set(['amount'])
  flush()
  expect(ordinary!.hasAttribute('tabindex')).toBe(false)
  const selectable = host.querySelectorAll<HTMLTableCellElement>('td')[1]!
  expect(selectable.getAttribute('aria-label')).toBe('查看甲')
  expect(selectable.getAttribute('aria-current')).toBe('false')
  selectable.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }))
  flush()
  expect(onSelect).toHaveBeenCalledWith({ row: { name: '甲', amount: 2 }, rowIndex: 0, columnKey: 'amount' })
  expect(selectable.getAttribute('aria-current')).toBe('true')
  columns.set([])
  flush()
  const disabled = host.querySelectorAll<HTMLTableCellElement>('td')[1]!
  expect(disabled.tabIndex).toBe(-1)
  expect(disabled.hasAttribute('data-plugin')).toBe(false)
  expect(disabled.hasAttribute('aria-label')).toBe(false)
  expect(disabled.hasAttribute('aria-current')).toBe(false)
  disabled.click()
  expect(onSelect).toHaveBeenCalledTimes(1)
})

test('原生吸附仅在真实滚动后出现方向阴影并在返回时消失', async () => {
  host.style.width = '220px'
  dispose = render(() => <Table data={Array.from({ length: 12 }, (_, n) => ({ name: `行${n}`, amount: n }))}
    $stickyHeader $stickyFirstColumn $maxHeight="120px" $columnMinWidths={{ name: 160, amount: 160 }} />, host)
  const root = host.querySelector<HTMLElement>('.Table')!
  const corner = root.querySelector<HTMLElement>('th')!
  const first = root.querySelector<HTMLElement>('td')!
  const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  const shadow = (node: Element, pseudo: string) => getComputedStyle(node, pseudo).boxShadow
  await frame()
  expect(getComputedStyle(corner, '::after').height).toBe('1px')
  expect(getComputedStyle(first, '::before').width).toBe('1px')
  expect(shadow(corner, '::after')).toBe('none')
  expect(shadow(first, '::before')).toBe('none')
  root.scrollLeft = 80
  await frame()
  expect(shadow(corner, '::after')).toBe('none')
  expect(shadow(corner, '::before')).not.toBe('none')
  expect(shadow(first, '::before')).not.toBe('none')
  root.scrollLeft = 0
  root.scrollTop = 70
  await frame()
  expect(shadow(corner, '::after')).not.toBe('none')
  expect(shadow(corner, '::before')).toBe('none')
  expect(shadow(first, '::before')).toBe('none')
  root.scrollLeft = 80
  await frame()
  expect(shadow(corner, '::before')).not.toBe('none')
  expect(shadow(first, '::before')).not.toBe('none')
  root.scrollTop = 0
  root.scrollLeft = 0
  await frame()
  expect(shadow(corner, '::after')).toBe('none')
  expect(shadow(corner, '::before')).toBe('none')
  expect(shadow(first, '::before')).toBe('none')
})

test('嵌套表格不继承外层单元格的吸附阴影', async () => {
  host.style.width = '200px'
  dispose = render(() => <Table data={[{ nested: '内表', other: '后列' }]}
    $stickyFirstColumn $columnMinWidths={{ nested: 240, other: 240 }}
    renderParts={{ tableCell: { nested: () => <Table data={[{ value: '内表' }]} /> } }} />, host)
  const outer = host.querySelector<HTMLElement>('.Table')!
  outer.scrollLeft = 80
  await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  const outerCell = outer.querySelector('tbody > tr > td')!
  const innerCell = outer.querySelector('tbody td tbody td')!
  expect(getComputedStyle(outerCell, '::before').boxShadow).not.toBe('none')
  expect(getComputedStyle(innerCell, '::before').boxShadow).toBe('none')
})
