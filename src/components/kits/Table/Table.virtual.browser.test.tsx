/** 虚拟窗口移动时，仍在范围内的内容应保持同一实例。 */
import { afterEach, beforeEach, expect, test } from 'vitest'
import { cssRoot } from '@/style-system'
import '@/css/all-base.css'
import { createState, flush, render, val } from '@/foundation'
import { Table } from './Table'

let dispose: (() => void) | undefined
let style: HTMLStyleElement
beforeEach(() => { style = document.head.appendChild(document.createElement('style')); style.id = 'css-root'; cssRoot.mount() })
afterEach(() => { dispose?.(); style.remove(); document.body.replaceChildren() })

test('滚动窗口保留仍在范围内的格与其内容', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const rows = Array.from({ length: 60 }, (_, id) => ({ id: String(id), value: `项目${id}` }))
  dispose = render(() => <Table data={rows} keys={['id', 'value']} $maxHeight="160px"
    virtual={{ key: 'table-window-identity-test', rowKey: row => row.id }}
    cellAriaLabel={{ value: row => row.id }} selectableColumns={['value']} onCellSelect={() => {}}
    renderParts={{ tableCell: { value: () => <canvas height={20} /> } }} />, host)
  const root = host.querySelector<HTMLElement>('.Table')!
  await expect.poll(() => root.querySelectorAll('tbody td canvas').length).toBeGreaterThan(1)
  await expect.poll(async () => {
    const height = root.scrollHeight
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    return root.scrollHeight === height
  }).toBe(true)
  expect(root.scrollLeft).toBe(0)
  const bounds = root.getBoundingClientRect()
  const cell = [...root.querySelectorAll<HTMLTableCellElement>('tbody td[aria-label]')]
    .find(item => { const rect = item.getBoundingClientRect(); return rect.top >= bounds.top + 80 && rect.bottom <= bounds.bottom })!
  const canvas = cell.querySelector('canvas')
  root.scrollTop += 60
  for (let frame = 0; frame < 15; frame++) {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    expect(cell.isConnected).toBe(true)
    expect(cell.querySelector('canvas')).toBe(canvas)
  }
})

test('数据前插后保持可见行的屏幕位置', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const rows = createState(Array.from({ length: 60 }, (_, id) => ({ id: String(id), value: `项目${id}` })))
  dispose = render(() => <Table data={rows} keys={['id', 'value']} $maxHeight="160px"
    virtual={{ key: 'table-reorder-anchor-test', rowKey: row => row.id }}
    cellAriaLabel={{ value: row => row.id }} selectableColumns={['value']} onCellSelect={() => {}} />, host)
  const root = host.querySelector<HTMLElement>('.Table')!
  await expect.poll(() => root.scrollHeight).toBeGreaterThan(500)
  root.scrollTop = 500
  await new Promise<void>(resolve => setTimeout(resolve, 300))
  const top = root.getBoundingClientRect().top
  const cell = [...root.querySelectorAll<HTMLTableCellElement>('tbody td[aria-label]')]
    .find(item => item.getBoundingClientRect().top >= top + 40)!
  const label = cell.getAttribute('aria-label'), position = cell.getBoundingClientRect().top
  rows.set([{ id: 'new', value: '新项目' }, ...val(rows)])
  flush()
  await new Promise<void>(resolve => setTimeout(resolve, 300))
  const after = root.querySelector<HTMLTableCellElement>(`tbody td[aria-label="${label}"]`)!
  expect(after).toBe(cell)
  expect(Math.abs(after.getBoundingClientRect().top - position)).toBeLessThan(2)
})

test('内容增高时锚点不跳且内容高度平滑抵达完整终态', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const rows = Array.from({ length: 50 }, (_, id) => ({ id: String(id), value: `项目${id}` }))
  const key = `transition-${crypto.randomUUID()}`
  dispose = render(() => <Table data={rows} keys={['id', 'value']} $maxHeight="180px" $stickyHeader
    virtual={{ key, rowKey: row => row.id }}
    cellAriaLabel={{ value: row => row.id }} selectableColumns={['value']} onCellSelect={() => {}} />, host)
  const root = host.querySelector<HTMLElement>('.Table')!
  await expect.poll(() => root.scrollHeight).toBeGreaterThan(500)
  root.scrollTop = 500
  await new Promise<void>(resolve => setTimeout(resolve, 300))
  const top = root.getBoundingClientRect().top
  const rowCells = [...root.querySelectorAll<HTMLTableCellElement>('tbody td[aria-label]')]
  const above = rowCells.find(cell => cell.getBoundingClientRect().bottom < top)!
  const sentinel = rowCells.find(cell => cell.getBoundingClientRect().top > top + 60)!
  const position = sentinel.getBoundingClientRect().top
  const natural = above.querySelector<HTMLElement>('.Table-natural-content')!
  const allocation = above.querySelector<HTMLElement>('.Table-allocation')!
  const extra = document.createElement('div'); extra.style.height = '80px'; natural.append(extra)
  const samples: { position: number; visual: number; natural: number; allocation: number; clip: string }[] = []
  for (let frame = 0; frame < 24; frame++) {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    samples.push({ position: sentinel.getBoundingClientRect().top, visual: natural.getBoundingClientRect().height,
      natural: natural.offsetHeight, allocation: allocation.getBoundingClientRect().height, clip: getComputedStyle(natural).clipPath })
  }
  expect(Math.max(...samples.map(sample => Math.abs(sample.position - position)))).toBeLessThan(2)
  expect(samples.some(sample => sample.clip !== 'none' && sample.clip !== 'inset(0px)')).toBe(true)
  expect(samples.every(sample => Math.abs(sample.visual - sample.natural) < 1)).toBe(true)
  expect(samples.at(-1)!.clip).toBe('none')
  expect(extra.getBoundingClientRect().bottom).toBeLessThanOrEqual(allocation.getBoundingClientRect().bottom)
})

test('表头内容变宽时保持字形并揭示完整新宽度', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  host.style.width = '300px'
  const key = `width-transition-${crypto.randomUUID()}`
  dispose = render(() => <Table data={[{ id: '1', title: '短' }]} keys={['id', 'title']}
    virtual={{ key, rowKey: row => row.id }} />, host)
  const header = host.querySelectorAll<HTMLElement>('thead th')[1]
  await new Promise<void>(resolve => setTimeout(resolve, 300))
  const before = header.getBoundingClientRect().width
  header.append(document.createTextNode('这是显著更长的表头文字用于检验列宽'))
  const samples: { width: number; clip: string; transform: string }[] = []
  for (let frame = 0; frame < 30; frame++) {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    const css = getComputedStyle(header)
    samples.push({ width: header.getBoundingClientRect().width, clip: css.clipPath, transform: css.transform })
  }
  expect(samples.at(-1)!.width).toBeGreaterThan(before)
  expect(samples.some(sample => sample.clip !== 'none' && sample.clip !== 'inset(0px)')).toBe(true)
  expect(samples.every(sample => sample.transform === 'none')).toBe(true)
  expect(samples.at(-1)!.clip).toBe('none')
})
