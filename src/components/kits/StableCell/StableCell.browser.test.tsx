/**
 * StableCell 独立尺寸能力的浏览器验收。
 *
 * 直接验证实际占位、空间过渡和历史恢复，不借 Table 隐藏未接通的能力。
 *
 * 布局集成由 Table 的测试另行覆盖。
 */
import { afterEach, beforeEach, expect, test } from 'vitest'
import { createState, flush, render, val } from '@/foundation'
import { cssRoot, cssTokenName } from '@/style-system'
import { StableCell } from './StableCell'
import { Piv } from '../../Piv/Piv'
import { createStableCellMemory } from './stableCellMemory'
import { getElementSizeMemory } from '@/capabilities/sizeMemory/sizeMemory'
import { createIndexedDBStore } from '@/capabilities/browser/indexedDB/store'
import '@/css/uikit-root.css'

/** 当前测试的挂载宿主。 */
let host: HTMLElement
/** 当前根的清理动作。 */
let dispose: (() => void) | undefined
/** 样式挂载点。 */
let style: HTMLStyleElement
beforeEach(() => {
  host = document.body.appendChild(document.createElement('main'))
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
})
afterEach(() => {
  dispose?.()
  host.remove()
  style.remove()
})

test('尺寸 Token 在实例内覆盖，支持更新清空并优先于加载占位', async () => {
  const $stableCellWidth = createState<string | undefined>('120px')
  const $stableCellHeight = createState<string | undefined>('44px')
  const ready = createState(false)
  const key = crypto.randomUUID()
  dispose = render(
    () => (
      <>
        <StableCell
          identity={{ widthKey: 'value', source: 'first' }}
          scope={{ width: key + '-w', height: key + '-h' }}
          ready={ready}
          $stableCellWidth={$stableCellWidth}
          $stableCellHeight={$stableCellHeight}
        >
          <Piv>内容</Piv>
        </StableCell>
        <StableCell
          identity={{ widthKey: 'value', source: 'second' }}
          scope={{ width: key + '-other-w', height: key + '-other-h' }}
          $stableCellWidth="80px"
          $stableCellHeight="24px"
        >
          <Piv>另一个实例</Piv>
        </StableCell>
      </>
    ),
    host,
  )
  const roots = host.querySelectorAll<HTMLElement>('.StableCell')
  const first = roots[0]!
  const second = roots[1]!
  expect(first.style.getPropertyValue(cssTokenName('stable-cell-width'))).toBe('120px')
  expect(first.style.getPropertyValue(cssTokenName('stable-cell-height'))).toBe('44px')
  await expect.poll(() => getComputedStyle(first).width).toBe('120px')
  await expect.poll(() => getComputedStyle(first).height).toBe('44px')

  $stableCellWidth.set('160px')
  $stableCellHeight.set('60px')
  flush()
  expect(first.style.getPropertyValue(cssTokenName('stable-cell-width'))).toBe('160px')
  expect(first.style.getPropertyValue(cssTokenName('stable-cell-height'))).toBe('60px')
  expect(second.style.getPropertyValue(cssTokenName('stable-cell-width'))).toBe('80px')
  expect(second.style.getPropertyValue(cssTokenName('stable-cell-height'))).toBe('24px')

  // 仍在加载时清空一个维度，只让该维度恢复记忆或估计占位。
  $stableCellWidth.set(undefined)
  flush()
  expect(first.style.getPropertyValue(cssTokenName('stable-cell-width'))).toMatch(/^\d+(\.\d+)?px$/)
  expect(first.style.getPropertyValue(cssTokenName('stable-cell-width'))).not.toBe('160px')
  expect(first.style.getPropertyValue(cssTokenName('stable-cell-height'))).toBe('60px')

  // 加载结束后清空显式尺寸，恢复 auto，不再保留加载阶段的占位值。
  ready.set(true)
  $stableCellWidth.set(undefined)
  $stableCellHeight.set(undefined)
  flush()
  expect(first.style.getPropertyValue(cssTokenName('stable-cell-width'))).toBe('')
  expect(first.style.getPropertyValue(cssTokenName('stable-cell-height'))).toBe('')
  expect(second.style.getPropertyValue(cssTokenName('stable-cell-width'))).toBe('80px')
})

test('独立内容增高及收缩时真实空间平滑变化且最终完整显示', async () => {
  /** 当前自然内容高度。 */
  const $contentHeight = createState(20)
  /** 本测试独立布局作用域。 */
  const key = crypto.randomUUID()
  dispose = render(
    () => (
      <StableCell identity={{ widthKey: 'value', source: 'item' }} scope={{ width: key + '-w', height: key + '-h' }}>
        <div style={{ height: String(val($contentHeight)) + 'px' }}>内容</div>
      </StableCell>
    ),
    host,
  )
  /** 真实占位外框。 */
  const cell = host.querySelector<HTMLElement>('.StableCell')!
  await expect.poll(() => Math.round(cell.getBoundingClientRect().height)).toBe(20)
  $contentHeight.set(100)
  flush()
  /** 整段空间过渡的采样。 */
  const heights: number[] = []
  for (let frame = 0; frame < 30; frame++) {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    heights.push(cell.getBoundingClientRect().height)
  }
  expect(heights.some(height => height > 21 && height < 99)).toBe(true)
  await expect.poll(() => Math.round(cell.getBoundingClientRect().height)).toBe(100)
  expect(getComputedStyle(cell).transform).toBe('none')
  $contentHeight.set(20)
  flush()
  await expect.poll(() => Math.round(cell.getBoundingClientRect().height)).toBe(20)
  expect(host.querySelector('.StableCell')).toBe(cell)
})

test('块级无文字 Canvas 仍贡献固有宽度，百分比 Canvas 跟随分配宽度', async () => {
  /** 分配宽度不作为自然尺寸记录。 */
  host.style.width = '200px'
  /** 本例独立作用域。 */
  const key = crypto.randomUUID()
  /** 直接读取固有尺寸结果，不以显示外框冒充记忆。 */
  const memory = createStableCellMemory()
  dispose = render(
    () => (
      <StableCell
        memory={memory}
        identity={{ widthKey: 'value', source: 'item' }}
        scope={{ width: key + '-w', height: key + '-h' }}
      >
        <canvas width={400} height={40} style={{ display: 'block' }} />
        <canvas width={400} height={40} style={{ display: 'block', width: '100%' }} />
      </StableCell>
    ),
    host,
  )
  await expect.poll(() => memory.read(['value'], []).widths[0]).toBe(400)
  const minimumWidth = () => memory.read(['value'], [], { allocateWidths: (_, minimum) => minimum }).widths[0]
  expect(minimumWidth()).toBe(400)
  const [intrinsic, fluid] = host.querySelectorAll('canvas')
  expect(fluid.getBoundingClientRect().width).toBe(200)
  intrinsic.width = 80
  await expect.poll(minimumWidth).toBe(80)
  memory.dispose()
})

test('过渡期间内容再次变化后仍回到自然尺寸，后续变化继续平滑', async () => {
  const $contentHeight = createState(20)
  const key = crypto.randomUUID()
  dispose = render(
    () => (
      <StableCell identity={{ widthKey: 'value', source: 'item' }} scope={{ width: key + '-w', height: key + '-h' }}>
        <div style={{ height: String(val($contentHeight)) + 'px' }}>{String(val($contentHeight))}</div>
      </StableCell>
    ),
    host,
  )
  const cell = host.querySelector<HTMLElement>('.StableCell')!
  await expect.poll(() => Math.round(cell.getBoundingClientRect().height)).toBe(20)
  $contentHeight.set(100)
  flush()
  await new Promise<void>(resolve => setTimeout(resolve, 60))
  $contentHeight.set(150)
  flush()
  await expect.poll(() => Math.round(cell.getBoundingClientRect().height), { timeout: 2000 }).toBe(150)
  await new Promise<void>(resolve => setTimeout(resolve, 250))
  $contentHeight.set(40)
  flush()
  const heights: number[] = []
  for (let frame = 0; frame < 30; frame++) {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    heights.push(cell.getBoundingClientRect().height)
  }
  expect(heights.some(height => height > 41 && height < 149)).toBe(true)
  expect(Math.round(heights.at(-1)!)).toBe(40)
})

test('分配宽度不变时文字变化仍更新自然宽度记录', async () => {
  host.style.width = '500px'
  const key = crypto.randomUUID()
  const text = createState('短')
  const memory = createStableCellMemory()
  dispose = render(
    () => (
      <StableCell
        memory={memory}
        identity={{ widthKey: 'value', source: 'item' }}
        scope={{ width: key + '-w', height: key + '-h' }}
      >
        {val(text)}
      </StableCell>
    ),
    host,
  )
  await expect.poll(() => memory.measured).toBe(true)
  const before = memory.read(['value'], []).widths[0]
  text.set('这是一段明显比原来更长的内容，用于验证自然宽度更新')
  flush()
  await expect.poll(() => memory.read(['value'], []).widths[0]).toBeGreaterThan(before + 50)
  expect(host.querySelector<HTMLElement>('.StableCell')!.getBoundingClientRect().width).toBe(500)
  memory.dispose()
})

test('内容盒固定时，外部分配宽度和根内边距改变仍更新高度记忆', async () => {
  host.style.width = '300px'
  const root = host.appendChild(document.createElement('div'))
  root.style.cssText = 'height:100px;box-sizing:border-box;overflow:clip;padding-block:var(--test-padding,0px)'
  const content = root.appendChild(document.createElement('div'))
  content.style.cssText = 'width:90px;height:30px'
  content.textContent = '短'
  const key = crypto.randomUUID()
  const heights = getElementSizeMemory(key + '-h')
  const initial = JSON.stringify(['row', 'value', '300'])
  const expanded = JSON.stringify(['row', 'value', '400'])
  // 由外部布局响应实测结果，根与内容的宽度声明都不改变。
  const memory = createStableCellMemory(() => {
    if (content.textContent !== '短' && host.style.width === '300px') host.style.width = '400px'
  })
  dispose = () => memory.dispose()
  memory.use({ width: key + '-w', height: key + '-h' })
  memory.observe(root, content, { source: 'item', widthKey: 'value', heightKey: 'row' })
  await expect.poll(() => heights.sizes[initial]).toBe(30)
  content.textContent = '文字变长但内容盒不变'
  await expect.poll(() => heights.sizes[expanded]).toBe(30)
  host.style.setProperty('--test-padding', '10px')
  await expect.poll(() => heights.sizes[expanded]).toBe(50)
  expect([root.offsetHeight, content.offsetHeight]).toEqual([100, 30])
})

test('独立加载占位消费已有内存历史，实测优先于迟到恢复', async () => {
  /** 本测试对应的布局作用域。 */
  const key = crypto.randomUUID()
  /** 已有历史的底层记录。 */
  const width = getElementSizeMemory(key + '-w')
  /** 已有历史的高度记录。 */
  const height = getElementSizeMemory(key + '-h')
  await Promise.all([width.loaded, height.loaded])
  width.remember(JSON.stringify(['value', 'item']), 140)
  height.remember(JSON.stringify(['item', 'value', '140']), 90)
  /** 加载阶段暂时没有可测真实内容。 */
  const ready = createState(false)
  dispose = render(
    () => (
      <StableCell
        identity={{ widthKey: 'value', source: 'item' }}
        scope={{ width: key + '-w', height: key + '-h' }}
        ready={ready}
      >
        <div style={{ height: '30px' }}>内容</div>
      </StableCell>
    ),
    host,
  )
  /** 独立实例必须消费记录形成占位。 */
  const cell = host.querySelector<HTMLElement>('.StableCell')!
  await expect.poll(() => Math.round(cell.getBoundingClientRect().height)).toBe(90)
  ready.set(true)
  flush()
  const transitionHeights: number[] = []
  for (let frame = 0; frame < 30; frame++) {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    transitionHeights.push(cell.getBoundingClientRect().height)
  }
  expect(transitionHeights.some(value => value > 31 && value < 89)).toBe(true)
  await expect.poll(() => [
    Math.round(cell.getBoundingClientRect().height),
    getComputedStyle(cell).width,
  ]).toEqual([30, getComputedStyle(host).width])
  height.restore({ [JSON.stringify(['item', 'value', '140'])]: 200 })
  expect(height.sizes[JSON.stringify(['item', 'value', '140'])]).not.toBe(200)
})

test('未知项只用显式同类样本估计，分配宽度决定高度记录有效性', async () => {
  /** 独立尺寸控制器及作用域。 */
  const key = crypto.randomUUID()
  /** 已有宽度样本。 */
  const widths = getElementSizeMemory(key + '-w')
  /** 已有宽度条件对应的高度样本。 */
  const heights = getElementSizeMemory(key + '-h')
  await Promise.all([widths.loaded, heights.loaded])
  widths.remember(JSON.stringify(['wide', 'sample']), 400)
  widths.remember(JSON.stringify(['small', 'sample']), 100)
  heights.remember(JSON.stringify(['item', 'wide', '80']), 120)
  /** 消费记录并执行估计的唯一能力。 */
  const memory = createStableCellMemory()
  memory.use({ width: key + '-w', height: key + '-h' })
  expect(memory.read(['wide', 'new', 'small'], [], { groups: ['large', 'small', 'small'] }).widths).toEqual([
    400, 100, 100,
  ])
  expect(memory.read(['wide'], ['item'], { allocateWidths: () => [80] }).heights).toEqual([120])
  memory.dispose()
})

test('同类均值保留零值与重复请求的样本次数，不混入其他类别', async () => {
  /** 仅供本次尺寸估计的隔离作用域。 */
  const identity = crypto.randomUUID()
  /** 已有自然宽度，包含有效的零尺寸。 */
  const widths = getElementSizeMemory(identity + '-w')
  await widths.loaded
  widths.restore({
    [JSON.stringify(['zero', 'sample'])]: 0,
    [JSON.stringify(['known', 'sample'])]: 90,
    [JSON.stringify(['wide', 'sample'])]: 300,
  })
  /** 直接调用真实尺寸读取，不依赖挂载内容制造样本。 */
  const memory = createStableCellMemory()
  try {
    memory.use({ width: identity + '-w', height: identity + '-h' })
    expect(memory.read(
      ['zero', 'known', 'known', 'new', 'wide', 'wide-new', 'empty'],
      [],
      { groups: ['small', 'small', 'small', 'small', 'large', 'large', 'none'] },
    ).widths).toEqual([0, 90, 90, 60, 300, 300, 1])
  } finally {
    memory.dispose()
  }
})

test('迟到 IndexedDB 历史按最新身份过滤，不恢复已退出来源的尺寸贡献', async () => {
  /** 尚未建立页面尺寸对象的新作用域。 */
  const key = crypto.randomUUID()
  /** 真实持久记录，最大项属于已经退出的来源。 */
  const store = createIndexedDBStore<Record<string, number>>('uikit-element-size-memory', 'sizes')
  await store.setItem([key + '-w', 0], {
    [JSON.stringify(['value', 'removed'])]: 900,
    [JSON.stringify(['value', 'removed', 'minimum'])]: 600,
    [JSON.stringify(['value', 'live'])]: 100,
    [JSON.stringify(['value', 'live', 'minimum'])]: 70,
  })
  /** 恢复完成信号，来源筛选必须先于异步恢复。 */
  let restored!: () => void
  const done = new Promise<void>(resolve => {
    restored = resolve
  })
  const memory = createStableCellMemory(() => restored())
  memory.use({ width: key + '-w', height: key + '-h' })
  memory.retain(new Set(['value']), new Set(), new Set(['live']))
  await done
  expect(memory.read(['value'], []).widths).toEqual([100])
  expect(memory.read(['value'], [], { allocateWidths: (_, minimum) => minimum }).widths).toEqual([70])
  memory.dispose()
})

test('暂停期间切换到已读作用域，旧作用域迟到的历史仍让当前作用域恢复', async () => {
  /** 当前作用域的历史已从 IndexedDB 读取，尚未应用到布局。 */
  const current = { width: crypto.randomUUID(), height: crypto.randomUUID() }
  /** 前一个作用域要等新的 IndexedDB 请求完成。 */
  const previous = { width: crypto.randomUUID(), height: crypto.randomUUID() }
  /** 写入历史数据，读回仍走尺寸控制器平时使用的存储。 */
  const store = createIndexedDBStore<Record<string, number>>('uikit-element-size-memory', 'sizes')
  await store.setItem([current.width, 0], {
    [JSON.stringify(['value', 'item'])]: 140,
    [JSON.stringify(['removed', 'item'])]: 300,
  })
  await store.setItem([current.height, 0], {
    [JSON.stringify(['row', 'value', '140'])]: 40,
    [JSON.stringify(['row', 'removed', '140'])]: 90,
  })
  await Promise.all([getElementSizeMemory(current.width).loaded, getElementSizeMemory(current.height).loaded])

  /** 运动结束前，两个作用域都不能将历史发布到当前布局。 */
  let paused = true
  /** 只通过调用方能读取的尺寸判断恢复结果。 */
  const memory = createStableCellMemory(undefined, () => paused)
  dispose = () => memory.dispose()
  memory.use(previous)
  memory.use(current)
  await Promise.all([getElementSizeMemory(previous.width).loaded, getElementSizeMemory(previous.height).loaded])
  expect(memory.read(['value'], []).widths).toEqual([1])

  // 暂停时删除列，恢复后该列再次出现也不能带回旧宽度和行高。
  memory.retain(new Set(['value']), new Set(['row']), new Set(['item']))
  paused = false
  memory.resumeMeasurements()
  expect(memory.read(['value', 'removed'], ['row'])).toEqual({ widths: [140, 140], heights: [40] })
})
