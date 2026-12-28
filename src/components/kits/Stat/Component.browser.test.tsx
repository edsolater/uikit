/** 在浏览器真实排版后检查空内容、折行、动态高度策略及实例隔离。 */
import { expect, test } from 'vitest'
import { createState, render, val } from '@/foundation'
import { cssRoot } from '@/style-system'
import { createIndexedDBStore } from '@/capabilities/browser/indexedDB/store'
import { Stat } from './Component'

test('Stat 无持久化位置时不等待 ready，记住高度峰值并随 fitContent 收放', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host.style.cssText = 'width:300px;line-height:20px'
  const text = createState(''),
    fit = createState(false)
  /** 无持久化位置时，未完成的就绪来源不应阻塞自然高度观察。 */
  const ready = new Promise<boolean>(() => {})
  const mount = () => render(
    () => (
      <Stat
        fitContent={fit}
        ready={ready}
        shadowProps={{ htmlProps: { 'data-fit-content': '' } }}
      >
        {val(text)}
      </Stat>
    ),
    host,
  )
  let dispose = mount()
  const height = () => host.firstElementChild!.getBoundingClientRect().height
  const settle = () =>
    new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    )
  try {
    expect(height()).toBe(20)
    expect(host.firstElementChild?.hasAttribute('data-fit-content')).toBe(false)
    text.set('读数 '.repeat(28))
    host.style.width = '65px'
    await settle()
    const peak = height()
    expect(peak).toBeGreaterThan(40)
    host.style.width = '300px'
    await settle()
    expect(height()).toBe(peak)
    text.set('短')
    await settle()
    expect(height()).toBe(peak)
    text.set('')
    await settle()
    expect(height()).toBe(peak)
    fit.set(true)
    await settle()
    expect(height()).toBe(0)
    expect(host.firstElementChild?.getAttribute('data-fit-content')).toBe('')
    fit.set(false)
    await settle()
    expect(height()).toBe(peak)
    expect(host.firstElementChild?.hasAttribute('data-fit-content')).toBe(false)
    dispose()
    dispose = mount()
    await settle()
    expect(height()).toBe(20)
    host.style.cssText = 'display:flex;height:180px;line-height:20px'
    await settle()
    expect(height()).toBe(180)
    host.style.height = 'auto'
    await settle()
    expect(height()).toBe(20)
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})

test('Stat 按稳定位置和宽度复用高度，只落盘真实内容', async () => {
  const heightKey = 'test.stat.height'
  const store = createIndexedDBStore<{ widthBucket: number; heightPx: number }>(
    'uikit-stat-heights',
    'heights',
  )
  const narrow = { widthBucket: 9, heightPx: 100 }
  const wide = { widthBucket: 15, heightPx: 70 }
  await store.setItem([heightKey, narrow.widthBucket], narrow)
  await store.setItem([heightKey, wide.widthBucket], wide)

  const host = document.body.appendChild(document.createElement('div'))
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host.style.cssText = 'width:300px;line-height:20px'
  const ready = createState(false)
  const fitContent = createState(false)
  const contentHeight = createState(56)
  const dispose = render(
    () => (
      <Stat heightKey={heightKey} ready={ready} fitContent={fitContent}>
        <div style={{ height: `${val(contentHeight)}px` }} />
      </Stat>
    ),
    host,
  )
  const height = () => host.firstElementChild!.getBoundingClientRect().height
  const records = async () => (await store.getItemsByPrefix([heightKey]))[0]
  try {
    await expect.poll(height).toBe(100)
    host.style.width = '490px'
    await expect.poll(height).toBe(70)
    expect(await records()).toEqual([narrow, wide])

    // 内容和占位等高时，ready 仍会触发落盘。
    ready.set(true)
    await expect.poll(records).toEqual([narrow, { ...wide, heightPx: 56 }])

    fitContent.set(true)
    contentHeight.set(88)
    await expect.poll(height).toBe(88)
    expect(await records()).toEqual([narrow, { ...wide, heightPx: 56 }])
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})
