/** 虚拟窗口移动时，仍在范围内的内容应保持同一实例。 */
import { afterEach, beforeEach, expect, test } from 'vitest'
import { cssRoot } from '@/style-system'
import '@/css/uikit-root.css'
import { createState, flush, render, val } from '@/foundation'
import { createIndexedDBStore } from '@/capabilities/browser/indexedDB/store'
import { Database } from '../Database/Database'

let dispose: (() => void) | undefined
let style: HTMLStyleElement
beforeEach(() => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
})
afterEach(() => {
  dispose?.()
  style.remove()
  document.body.replaceChildren()
})

test('首批实测与持久历史相同也会在原位补齐首屏', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  host.style.width = '640px'
  const rows = Array.from({ length: 60 }, (_, index) => ({
    name: `记录 ${index}`, first: '一', second: '二', third: '三',
  }))
  /** 相同布局使用独立持久身份，区分冷测量与只依靠历史恢复的暖启动。 */
  function mount(key: string) {
    dispose = render(() => (
      <Database data={rows} keys={['name', 'first', 'second', 'third']}
        rowKey={row => row.name}
        tableSettings={{ $stickyHeader: true, $stickyFirstColumn: true, $maxHeight: "320px", virtual: { key } }} />
    ), host)
    return host.querySelector<HTMLElement>('.Table')!
  }
  // 第三行第三列在首屏内，初始的单行采样范围无法交付它。
  const visibleCell = () => host.querySelector('[aria-rowindex="4"] > [role=cell][aria-colindex="3"]')
  const coldKey = crypto.randomUUID()
  const cold = mount(coldKey)
  await expect.poll(() => visibleCell()?.textContent).toBe('二')
  const widthGroup = Math.floor(cold.clientWidth / 32)
  /** 两次挂载仅更换身份，行列历史必须仍对应同一布局。 */
  const scopes = (key: string) => ['column', 'row'].map(axis =>
    JSON.stringify([key, axis, widthGroup, null, null, null, null, null]))
  const history = createIndexedDBStore<Record<string, number>>('uikit-element-size-memory', 'sizes')
  await expect.poll(async () => {
    const records = await history.getItemsByPrefix(scopes(coldKey))
    return records.every(([sizes]) => sizes && Object.keys(sizes).length > 0)
  }).toBe(true)
  dispose!()
  // 新身份只有已持久化的同布局记录，必须经过真正的历史恢复，不能沿用同页面中的测量对象。
  const warmKey = crypto.randomUUID()
  const records = await history.getItemsByPrefix(scopes(coldKey))
  await Promise.all(scopes(warmKey).map((scope, index) => history.setItem([scope, 0], records[index][0])))
  const warm = mount(warmKey)
  await expect.poll(() => visibleCell()?.textContent).toBe('二')
  expect(warm.scrollTop).toBe(0)
  expect(warm.scrollLeft).toBe(0)
})

test('滚动窗口保留仍在范围内的格与其内容', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const rows = Array.from({ length: 60 }, (_, id) => ({ id: String(id), value: `项目${id}` }))
  dispose = render(
    () => (
      <Database
        data={rows}
        keys={['id', 'value']}
        rowKey={row => row.id}
        tableSettings={{ $maxHeight: "160px", virtual: { key: 'table-window-identity-test' } }}
        cellAriaLabel={{ value: row => row.id }}
        selectableColumns={['value']}
        onCellSelect={() => {}}
        renderParts={{ tableCell: { value: () => <canvas height={20} /> } }}
      />
    ),
    host,
  )
  const root = host.querySelector<HTMLElement>('.Table')!
  await expect.poll(() => root.querySelectorAll('.Table-body [role="cell"] canvas').length).toBeGreaterThan(1)
  await expect
    .poll(async () => {
      const height = root.scrollHeight
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      return root.scrollHeight === height
    })
    .toBe(true)
  expect(root.scrollLeft).toBe(0)
  const bounds = root.getBoundingClientRect()
  const cell = [...root.querySelectorAll<HTMLElement>('.Table-body [role="cell"][aria-label]')].find(item => {
    const rect = item.getBoundingClientRect()
    return rect.top >= bounds.top + 80 && rect.bottom <= bounds.bottom
  })!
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
  dispose = render(
    () => (
      <Database
        data={rows}
        keys={['id', 'value']}
        rowKey={row => row.id}
        tableSettings={{ $maxHeight: "160px", $stickyHeader: true, virtual: { key: 'table-reorder-anchor-test' } }}
        cellAriaLabel={{ value: row => row.id }}
        selectableColumns={['value']}
        onCellSelect={() => {}}
      />
    ),
    host,
  )
  const root = host.querySelector<HTMLElement>('.Table')!
  await expect.poll(() => root.scrollHeight).toBeGreaterThan(500)
  root.scrollTop = 500
  // 锚点是表头下第一条可见行，下一行的位置还会受锚点行自身高度变化影响。
  const anchor = () => {
    const top = root.querySelector('.Table-header-cell')!.getBoundingClientRect().bottom
    return [...root.querySelectorAll<HTMLElement>('.Table-body [role="cell"][aria-label]')].find(item => {
      const rect = item.getBoundingClientRect()
      return rect.top <= top && rect.bottom > top
    })
  }
  await expect.poll(anchor).toBeDefined()
  await expect.poll(() => root.getAnimations({ subtree: true }).length).toBe(0)
  const cell = anchor()!
  const row = cell.closest('[role="row"]')!
  const index = Number(row.getAttribute('aria-rowindex'))
  const label = cell.getAttribute('aria-label'),
    position = cell.getBoundingClientRect().top
  rows.set([{ id: 'new', value: '新项目' }, ...val(rows)])
  flush()
  await expect.poll(() => row.getAttribute('aria-rowindex')).toBe(String(index + 1))
  await expect.poll(() => root.getAnimations({ subtree: true }).length).toBe(0)
  const after = root.querySelector<HTMLElement>(`.Table-body [role="cell"][aria-label="${label}"]`)!
  expect(after).toBe(cell)
  expect(Math.abs(after.getBoundingClientRect().top - position)).toBeLessThan(2)
})

test('内容增高时锚点不跳且内容高度平滑抵达完整终态', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const rows = Array.from({ length: 50 }, (_, id) => ({ id: String(id), value: `项目${id}` }))
  const key = `transition-${crypto.randomUUID()}`
  dispose = render(
    () => (
      <Database
        data={rows}
        keys={['id', 'value']}
        rowKey={row => row.id}
        tableSettings={{ $maxHeight: "180px", $stickyHeader: true, virtual: { key } }}
        cellAriaLabel={{ value: row => row.id }}
        selectableColumns={['value']}
        onCellSelect={() => {}}
      />
    ),
    host,
  )
  const root = host.querySelector<HTMLElement>('.Table')!
  await expect.poll(() => root.scrollHeight).toBeGreaterThan(500)
  root.scrollTop = 500
  await new Promise<void>(resolve => setTimeout(resolve, 300))
  // 滚动后新挂载的格子可能仍在从估计高度过渡，等它们稳定后再测这次增高。
  await expect.poll(() => root.getAnimations({ subtree: true }).length).toBe(0)
  const top = root.getBoundingClientRect().top
  const rowCells = [...root.querySelectorAll<HTMLElement>('.Table-body [role="cell"][aria-label]')]
  const above = rowCells.filter(cell => cell.getBoundingClientRect().bottom < top).at(-1)!
  const sentinel = rowCells.find(cell => cell.getBoundingClientRect().top > top + 60)!
  const position = sentinel.getBoundingClientRect().top
  const natural = above.querySelector<HTMLElement>('.StableCell-content')!
  const allocation = above
  const sameRowCell = allocation.previousElementSibling!
  const beforeHeight = allocation.getBoundingClientRect().height
  const extra = document.createElement('div')
  extra.style.height = '80px'
  natural.append(extra)
  const samples: { position: number; visual: number; natural: number; allocation: number; sameRowHeight: number; clip: string }[] = []
  for (let frame = 0; frame < 24; frame++) {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    samples.push({
      position: sentinel.getBoundingClientRect().top,
      visual: natural.getBoundingClientRect().height,
      natural: natural.offsetHeight,
      allocation: allocation.getBoundingClientRect().height,
      sameRowHeight: sameRowCell.getBoundingClientRect().height,
      clip: getComputedStyle(natural).clipPath,
    })
  }
  expect(Math.max(...samples.map(sample => Math.abs(sample.position - position)))).toBeLessThan(2)
  const finalHeight = samples.at(-1)!.allocation
  expect(finalHeight).toBeGreaterThan(beforeHeight + 60)
  // 新高度不能先跳到终点，再回到起点开始过渡。
  expect(samples.every((sample, index) => sample.allocation >= (samples[index - 1]?.allocation ?? beforeHeight) - 1)).toBe(true)
  expect(samples.some(sample => sample.allocation > beforeHeight + 1 && sample.allocation < finalHeight - 1)).toBe(true)
  expect(samples.every(sample => Math.abs(sample.allocation - sample.sameRowHeight) < 1)).toBe(true)
  expect(samples.every(sample => Math.abs(sample.visual - sample.natural) < 1)).toBe(true)
  expect(samples.at(-1)!.clip).toBe('none')
  expect(extra.getBoundingClientRect().bottom).toBeLessThanOrEqual(allocation.getBoundingClientRect().bottom)
})

test('表头内容变宽时保持字形并揭示完整新宽度', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  host.style.width = '300px'
  const key = `width-transition-${crypto.randomUUID()}`
  dispose = render(
    () => <Database data={[{ id: '1', title: '短' }]} keys={['id', 'title']} rowKey={row => row.id}
        tableSettings={{ virtual: { key } }} />,
    host,
  )
  await expect.poll(() => host.querySelectorAll('.Table-header [role="columnheader"]').length).toBe(2)
  const header = host.querySelectorAll<HTMLElement>('.Table-header [role="columnheader"]')[1]
  await new Promise<void>(resolve => setTimeout(resolve, 300))
  const before = header.getBoundingClientRect().width
  header.querySelector('.StableCell-content')!.append(document.createTextNode('这是显著更长的表头文字用于检验列宽'))
  const samples: { width: number; clip: string; transform: string }[] = []
  for (let frame = 0; frame < 30; frame++) {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    const css = getComputedStyle(header)
    samples.push({ width: header.getBoundingClientRect().width, clip: css.clipPath, transform: css.transform })
  }
  expect(samples.at(-1)!.width).toBeGreaterThan(before)
  expect(samples.some(sample => sample.width > before + 1 && sample.width < samples.at(-1)!.width - 1)).toBe(true)
  expect(samples.every(sample => sample.transform === 'none')).toBe(true)
  expect(samples.at(-1)!.clip).toBe('none')
})

test('显式窄列按实际宽度测量换行高度，最小宽度仍参与整表坐标', async () => {
  /** 实际布局只有两列，宽度受业务约束。 */
  const host = document.body.appendChild(document.createElement('main'))
  host.style.width = '220px'
  dispose = render(
    () => (
      <Database
        data={Array.from({ length: 20 }, (_, id) => ({
          id: String(id),
          value: '这段自然内容在窄列中需要换行并撑开真实空间。',
        }))}
        keys={['id', 'value']}
        rowKey={row => row.id}
        tableSettings={{
          $columnWidths: { id: '80px', value: '100px' },
          $maxHeight: "160px",
          virtual: { key: 'allocated-width-' + crypto.randomUUID() },
        }}
      />
    ),
    host,
  )
  /** 第一行被约束到实际宽度的内容格。 */
  await expect.poll(() => host.querySelector('.Table-cell[aria-colindex="2"]')).not.toBeNull()
  const cell = host.querySelector<HTMLElement>('.Table-cell[aria-colindex="2"]')!
  const content = cell.querySelector<HTMLElement>('.StableCell-content')!
  await expect.poll(() => content.offsetHeight).toBeGreaterThan(60)
  await expect.poll(() => cell.offsetHeight).toBeGreaterThanOrEqual(content.offsetHeight)
  expect(Math.round(cell.getBoundingClientRect().width)).toBe(100)
  dispose()
  dispose = render(
    () => (
      <Database
        data={[{ id: 'one', value: '内容' }]}
        keys={['id', 'value']}
        rowKey={row => row.id}
        tableSettings={{
          $columnMinWidths: { id: 100, value: 180 },
          $maxHeight: "160px",
          virtual: { key: 'minimum-width-' + crypto.randomUUID() },
        }}
      />
    ),
    host,
  )
  const root = host.querySelector<HTMLElement>('.Table')!
  await expect
    .poll(() => root.querySelector<HTMLElement>('.Table-cell[aria-colindex="2"]')?.offsetWidth ?? 0)
    .toBeGreaterThanOrEqual(180)
  expect(root.scrollWidth).toBeGreaterThanOrEqual(280)
})

test('离屏焦点格保持节点和键盘焦点，焦点离开后回收', async () => {
  /** 供纵向跨窗口移动的完整数据。 */
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(
    () => (
      <Database
        data={Array.from({ length: 80 }, (_, id) => ({ id: String(id), value: String(id) }))}
        keys={['id', 'value']}
        rowKey={row => row.id}
        tableSettings={{ $maxHeight: "160px", virtual: { key: 'focus-' + crypto.randomUUID() } }}
        selectableColumns={['value']}
        onCellSelect={() => {}}
        cellAriaLabel={{ value: row => '选择' + row.id }}
      />
    ),
    host,
  )
  /** 原生焦点所在格。 */
  await expect.poll(() => host.querySelector('[aria-label="选择0"]')).not.toBeNull()
  const cell = host.querySelector<HTMLElement>('[aria-label="选择0"]')!
  const root = host.querySelector<HTMLElement>('.Table')!
  cell.focus()
  root.scrollTop = 1800
  await expect.poll(() => host.querySelector('[aria-label="选择40"]')).not.toBeNull()
  expect(document.activeElement).toBe(cell)
  expect(cell.isConnected).toBe(true)
  cell.blur()
  await expect.poll(() => cell.isConnected).toBe(false)
})

test('前方宽列收窄后横向阅读锚保留列和屏幕偏移', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  host.style.width = '320px'
  const width = createState<string>('wide')
  const later = Array.from({ length: 14 }, (_, i) => 'c' + i)
  const row: Record<string, string> = {
    description: '会按照容器折行的长段说明。'.repeat(14),
    ...Object.fromEntries(later.map(key => [key, key])),
  }
  dispose = render(() => (
    <Database
      data={[row]}
      keys={['description', ...later]}
      rowKey={() => 'row'}
      tableSettings={{
        $columnWidths: { description: width, ...Object.fromEntries(later.map(key => [key, '100px'])) },
        virtual: { key: crypto.randomUUID() },
      }}
    />
  ), host)
  const root = host.querySelector<HTMLElement>('.Table')!
  const readingCell = () => root.querySelector<HTMLElement>('[role="cell"][aria-colindex="6"]')
  const first = () => root.querySelector<HTMLElement>('[role="columnheader"][aria-colindex="1"]')
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
  await expect.poll(() => Math.round(first()?.getBoundingClientRect().width ?? 0)).toBe(40 * rem)
  root.scrollLeft = 40 * rem + 420
  await expect.poll(() => readingCell()?.textContent).toBe('c4')
  const anchor = readingCell()!
  const distance = anchor.getBoundingClientRect().left - root.getBoundingClientRect().left
  expect(Math.abs(distance + 20)).toBeLessThan(2)
  width.set('compact')
  flush()
  await expect.poll(() => Math.round(first()?.getBoundingClientRect().width ?? 0)).toBe(8 * rem)
  await expect.poll(() => Math.abs((readingCell()?.getBoundingClientRect().left ?? Infinity) - root.getBoundingClientRect().left - distance)).toBeLessThan(2)
  expect(readingCell()).toBe(anchor)
})
