/** 对照真实原生滚动区间，验证 Table 自身的内容、属性与轨道在停稳后交付。 */
import { afterEach, expect, test } from 'vitest'
import { createState, flush, Loading, render, val } from '@/foundation'
import { cssRoot } from '@/style-system'
import '@/css/uikit-root.css'
import { Database } from '../Database/Database'

let teardown: (() => void) | undefined
afterEach(() => { teardown?.(); document.body.replaceChildren() })

test('滚动中只登记来源变化，停稳后交付最新内容、列和样式', async () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const host = document.body.appendChild(document.createElement('main'))
  const rows = Array.from({ length: 80 }, (_, id) => ({ id: String(id), text: '正文' + id }))
  const data = createState(rows)
  const keys = createState<Array<'id' | 'text' | 'extra'>>(['id', 'text'])
  const width = createState('120px')
  const styleConfig = createState<{ $cellPadding?: string; $stickyHeader?: boolean }>({})
  const label = createState('原提示')
  const field = createState('原字段')
  const pending = Promise.withResolvers<string>()
  const retained = Promise.withResolvers<string>()
  let retainedStarts = 0
  let late = false
  let pendingStarts = 0
  let starts = 0
  const unmount = render(() => (
    <Loading fallback="等待">
      <Database data={data} keys={keys} rowKey={row => row.id}
        tableSettings={{ $maxHeight: "200px", $columnWidths: { text: width }, virtual: { key: '真实原生滚动暂停交付' }, $styleConfig: styleConfig }}
        cellTitle={{ text: () => val(label) }}
        renderParts={{ tableCell: {
          text: (_, key, row) => {
            starts++
            if (row.id === '4' && late) { pendingStarts++; return pending.promise }
            if (row.id === '5' && row.text === '仍然需要') { retainedStarts++; return retained.promise }
            return row.id === '3' ? field : row.text
          },
        } }}
      />
    </Loading>
  ), host)
  teardown = () => { unmount(); style.remove() }
  const root = host.querySelector<HTMLElement>('.Table')!
  const text = (id: number) => root.querySelector<HTMLElement>(`[data-row-key="${id}"] [role="cell"][aria-colindex="2"]`)
  await expect.poll(() => text(4)?.textContent).toBe('正文4')
  await expect.poll(() => text(5)?.textContent).toBe('正文5')
  late = true
  const inFlight = rows.map(row => row.id === '5' ? { ...row, text: '仍然需要' } : row.id === '4' ? { ...row } : row)
  data.set(inFlight)
  await expect.poll(() => pendingStarts).toBe(1)
  await expect.poll(() => retainedStarts).toBe(1)
  const changes: MutationRecord[] = []
  const delivered: string[] = []
  let observing = false
  let startsAtInput = 0
  let startsAtRest = 0
  const observer = new MutationObserver(records => {
    if (observing) changes.push(...records)
    delivered.push(text(4)?.textContent ?? '')
  })
  observer.observe(root, { subtree: true, attributes: true, attributeOldValue: true, characterData: true, childList: true })
  const stopped = new Promise<void>(resolve => {
    // 在 Table 处理首个滚动事件前更新布局，让锚点先读到本次位移。
    root.addEventListener('scroll', () => {
      styleConfig.set({ $stickyHeader: true })
      flush()
    }, { capture: true, once: true })
    root.addEventListener('scroll', () => {
      observer.takeRecords()
      observing = true
      startsAtInput = starts
      late = false
      field.set('新字段')
      label.set('新提示')
      width.set('194px')
      styleConfig.set({ $cellPadding: '9px' })
      keys.set(['id', 'text', 'extra'])
      data.set(inFlight.map(row => row.id === '5' ? row : { ...row, text: '新正文' + row.id }))
      pending.resolve('过期正文')
      retained.resolve('有效正文')
      flush()
    }, { once: true })
    root.addEventListener('scrollend', () => {
      changes.push(...observer.takeRecords())
      observing = false
      startsAtRest = starts
      resolve()
    }, { once: true })
  })
  root.scrollTo({ top: 140, behavior: 'smooth' })
  try {
    await Promise.race([stopped, new Promise<void>((_,reject) => setTimeout(() => reject(new Error(JSON.stringify({top:root.scrollTop,height:root.clientHeight,scrollHeight:root.scrollHeight,observing,starts,retainedStarts,pendingStarts,connected:root.isConnected}))),2500))])
    expect(root.scrollTop).toBeGreaterThan(0)
    expect(startsAtRest).toBe(startsAtInput)
    expect(changes.map(change => [change.type, change.attributeName])).toEqual([])
    await expect.poll(() => text(3)?.textContent).toBe('新字段')
    await expect.poll(() => text(4)?.textContent).toBe('新正文4')
    await expect.poll(() => text(3)?.title).toBe('新提示')
    await expect.poll(() => root.querySelector('[role="table"]')?.getAttribute('aria-colcount')).toBe('3')
    await expect.poll(() => Math.round(text(3)?.getBoundingClientRect().width ?? 0)).toBe(194)
    await expect.poll(() => getComputedStyle(text(3)!).paddingTop).toBe('9px')
    expect(delivered).not.toContain('过期正文')
    await expect.poll(() => text(5)?.textContent).toBe('有效正文')
    expect(retainedStarts).toBe(1)
  } finally { observer.disconnect() }
})





test('缩短数据后分项退出旧行，已经开始的更新可以被原生滚动打断', async () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const host = document.body.appendChild(document.createElement('main'))
  const full = Array.from({ length: 1000 }, (_, id) => ({ id: String(id), amount: id }))
  const data = createState(full)
  const unmount = render(() => (
    <Database data={data} keys={['id', 'amount']} rowKey={row => row.id}
        tableSettings={{ $maxHeight: "480px", virtual: { key: '收缩中继续滚动' } }}/>
  ), host)
  teardown = () => { unmount(); style.remove() }
  const root = host.querySelector<HTMLElement>('.Table')!
  const originals = () => [...root.querySelectorAll<HTMLElement>('.Table-row')].filter(row => Number(row.dataset.rowKey) < 10)
  await expect.poll(() => originals().length).toBe(10)
  const retired = originals()
  let remainingAtFirstExit = -1
  let mutationWhileMoving = 0
  let moving = false
  const observer = new MutationObserver(items => {
    if (moving) mutationWhileMoving += items.length
    if (remainingAtFirstExit >= 0 || retired.every(row => row.isConnected)) return
    remainingAtFirstExit = retired.filter(row => row.isConnected).length
    root.scrollTo({ top: 180, behavior: 'smooth' })
  })
  observer.observe(root, { childList: true, subtree: true, attributes: true, characterData: true })
  const firstScroll = new Promise<void>(resolve => root.addEventListener('scroll', () => {
    observer.takeRecords()
    moving = true
    resolve()
  }, { once: true }))
  const rest = new Promise<void>(resolve => root.addEventListener('scrollend', () => {
    mutationWhileMoving += observer.takeRecords().length
    moving = false
    resolve()
  }, { once: true }))
  try {
    data.set(full.slice(10, 810).map(row => ({ ...row, amount: -row.amount })))
    await firstScroll
    expect(remainingAtFirstExit).toBeGreaterThan(0)
    await rest
    expect(mutationWhileMoving).toBe(0)
    await expect.poll(() => retired.some(row => row.isConnected)).toBe(false)
    await expect.poll(() => root.querySelector('[role="table"]')?.getAttribute('aria-rowcount')).toBe('801')
  } finally { observer.disconnect() }
})

test('重排行序一次发布，正文仍在按行更新时点击取得当前业务记录', async () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const host = document.body.appendChild(document.createElement('main'))
  const initial = Array.from({ length: 90 }, (_, id) => ({ id: String(id), text: '原' + id }))
  const records = createState(initial)
  let clicked: { row: typeof initial[number]; rowIndex: number } | undefined
  const unmount = render(() => (
    <Database data={records} keys={['id', 'text']} selectableColumns={['text']} onCellSelect={event => { clicked = event }}
      rowKey={row => row.id}
      tableSettings={{ $maxHeight: "230px", virtual: { key: '已发布的行序' } }}/>
  ), host)
  teardown = () => { unmount(); style.remove() }
  const root = host.querySelector<HTMLElement>('.Table')!
  const row = (id: number) => root.querySelector<HTMLElement>(`[data-row-key="${id}"]`)
  await expect.poll(() => row(2)?.querySelector('[aria-colindex="2"]')?.textContent).toBe('原2')
  const first = row(0)!
  const second = row(1)!
  const newFirst = { ...initial[1], text: '新1' }
  const newSecond = { ...initial[0], text: '新0' }
  const conflicts: string[][] = []
  let sawPosition = false
  const observer = new MutationObserver(() => {
    const positions = [first.getAttribute('aria-rowindex')!, second.getAttribute('aria-rowindex')!]
    if (positions[0] === positions[1]) conflicts.push(positions)
    if (sawPosition || positions[1] !== '2') return
    sawPosition = true
    second.querySelector<HTMLElement>('[aria-colindex="2"]')!.click()
    root.scrollTo({ top: 60, behavior: 'smooth' })
  })
  observer.observe(root, { subtree: true, attributes: true, attributeFilter: ['aria-rowindex'] })
  try {
    records.set([newFirst, newSecond, ...initial.slice(2)])
    await expect.poll(() => sawPosition).toBe(true)
    expect(conflicts).toEqual([])
    expect(clicked?.rowIndex).toBe(0)
    expect(Object.is(clicked?.row, newFirst)).toBe(true)
    await expect.poll(() => row(1)?.textContent).toContain('新1')
    expect(row(0)).toBe(first)
    expect(row(1)).toBe(second)
  } finally { observer.disconnect() }
})
