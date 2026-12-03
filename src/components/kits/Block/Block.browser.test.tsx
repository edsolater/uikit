/**
 * Block 的区域身份与存在条件验证。
 *
 * 检查原生根、首次延迟、节点复用与真实组件依赖。
 *
 * 让轻量区域继续复用 Piv，而不增加独立的显隐生命周期。
 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createState, flush, onCleanup, render } from '@/foundation'
import { cssRoot } from '@/style-system'
import { componentBoundaries } from '../../tools/ComponentIdentityMarker/ComponentIdentityMarker'
import { createInactivePlugin } from '../../plugins/tools/createInactivePlugin'
import { Block } from './Block'
import { Article } from '../Article/Article'
import { Flow } from '../Flow/Flow'
import { Grid } from '../Grid/Grid'
import { NamedRegionExample } from './examples/named-region'
import '@/css/uikit-root.css'

/** 当前渲染实例的退出入口。 */
let dispose: (() => void) | undefined

/** 每项测试独立挂载的区域。 */
let host: HTMLElement

/** 当前样式系统的实际挂载点。 */
let style: HTMLStyleElement

beforeEach(() => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
})

afterEach(() => {
  dispose?.()
  dispose = undefined
  host.remove()
  style.remove()
})

test('区域首次隐藏不创建子内容，恢复复用节点与输入状态，最终卸载才清理', () => {
  /** 同一存在条件跨越首次创建与后续复用。 */
  const visible = createState(false)
  /** 区域用途持续更新到结构查看和无障碍名称。 */
  const label = createState('研究编辑区域')
  /** 子内容构造和退出次数用于辨认重复生命周期。 */
  let initialized = 0, cleaned = 0
  /**
   * 用输入状态和退出行为观察区域是否复用同一份子内容。
   */
  function Editor() {
    initialized += 1
    onCleanup(() => { cleaned += 1 })
    return <input aria-label="备注" />
  }
  dispose = render(() => <Block as="section" label={label} if={visible}><Editor /></Block>, host)
  expect(host.firstElementChild).toBeNull()
  expect(initialized).toBe(0)
  /** 结构查看仍能说明尚未出现的区域负责什么。 */
  const boundary = [...componentBoundaries].find(value => value.componentName === 'Block')!
  expect(boundary.readLabel()).toBe('研究编辑区域')
  visible.set(true)
  flush()
  /** 首次建立的区域及输入应跨越后续显隐。 */
  const region = host.querySelector<HTMLElement>('section.Block')!
  const input = region.querySelector('input')!
  input.value = '保留的草稿'
  expect(initialized).toBe(1)
  expect(region.getAttribute('aria-label')).toBe('研究编辑区域')
  label.set('新的区域说明')
  flush()
  expect(region.getAttribute('aria-label')).toBe('新的区域说明')
  expect(boundary.readLabel()).toBe('新的区域说明')
  visible.set(false)
  flush()
  expect(region.isConnected).toBe(false)
  expect(cleaned).toBe(0)
  visible.set(true)
  flush()
  expect(host.querySelector('section.Block')).toBe(region)
  expect(region.querySelector('input')).toBe(input)
  expect(input.value).toBe('保留的草稿')
  expect(initialized).toBe(1)
  dispose()
  dispose = undefined
  expect(cleaned).toBe(1)
  expect(componentBoundaries.has(boundary)).toBe(false)
})

test('Block 将节点声明转交同一原生根，显式空条件隐藏', () => {
  const click = vi.fn()
  const receive = vi.fn()
  const title = createState('正文说明')
  const label = createState('补充区域')
  const describeRegion = createInactivePlugin({
    name: 'describeRegion',
    pluginCore({ addProps }) {
      addProps({ label: '插件说明' })
      return {}
    },
  })
  dispose = render(() => <>
    <Block
      as="article"
      on={{ click }}
      style={{ padding: '2px' }}
      htmlProps={{ title }}
      shadowProps={{ id: 'article-root', label }}
      is={describeRegion()}
      domRef={receive}
    >内容</Block>
    <Block label="空条件区域" if={undefined}>隐藏内容</Block>
    <Block label="假条件区域" if={false}>隐藏内容</Block>
  </>, host)
  /** 只有未声明条件的区域产生一个真实根。 */
  const regions = host.querySelectorAll<HTMLElement>('.Block')
  expect(regions.length).toBe(1)
  const region = regions[0]!
  expect(region.tagName).toBe('ARTICLE')
  expect(region.id).toBe('article-root')
  expect(region.hasAttribute('role')).toBe(false)
  const boundary = [...componentBoundaries].find(entry =>
    entry.componentName === 'Block' && entry.start.nextElementSibling === region,
  )!
  expect(region.getAttribute('aria-label')).toContain('补充区域')
  expect(region.getAttribute('aria-label')).toContain('插件说明')
  expect(boundary.readLabel()).toBe(region.getAttribute('aria-label'))
  expect(region.textContent).toBe('内容')
  expect(region.title).toBe('正文说明')
  expect(getComputedStyle(region).padding).toBe('2px')
  expect(getComputedStyle(region).position).toBe('static')
  expect(getComputedStyle(region).isolation).toBe('auto')
  expect(getComputedStyle(region).getPropertyValue('margin-trim')).toBe('block')
  expect(getComputedStyle(region).containerType).toBe('normal')
  expect(getComputedStyle(region).contentVisibility).toBe('visible')
  expect(receive).toHaveBeenCalledWith(region)
  title.set('更新说明')
  label.set('更新名称')
  flush()
  expect(region.title).toBe('更新说明')
  expect(region.getAttribute('aria-label')).toContain('更新名称')
  expect(boundary.readLabel()).toBe(region.getAttribute('aria-label'))
  region.click()
  expect(click).toHaveBeenCalledOnce()
})

test('公开示例在具名原生区域中承载子结构并裁切标题首外边距', () => {
  dispose = render(() => <NamedRegionExample />, host)
  const region = host.querySelector('section.Block[aria-label="研究备注编辑区域"]')!
  const heading = region.querySelector('h3')!
  expect(host.children).toHaveLength(1)
  expect(heading.getBoundingClientRect().top).toBeCloseTo(region.getBoundingClientRect().top)
  expect(region.querySelector('input')?.placeholder).toBe('例如：晚间流量下降')
})

test('正文、顺序流与网格分别通过真实 Block 交付同一根和身份边界', () => {
  const before = componentBoundaries.size
  const receive = vi.fn()
  const label = createState('正文')
  dispose = render(() => (
    <Article label={label} domRef={receive}>
      <Flow $col>
        <Grid $columns={2}>内容</Grid>
      </Flow>
    </Article>
  ), host)
  const article = host.firstElementChild!
  const flow = article.firstElementChild!
  const grid = flow.firstElementChild!
  expect(host.children).toHaveLength(1)
  expect(article.matches('article.Article.Block')).toBe(true)
  expect(article.hasAttribute('role')).toBe(false)
  expect(article.getAttribute('aria-label')).toBe('正文')
  expect(flow.matches('.Flow.Block')).toBe(true)
  expect(grid.matches('.Grid.Block')).toBe(true)
  expect(getComputedStyle(flow).flexDirection).toBe('column')
  expect(getComputedStyle(grid).display).toBe('grid')
  expect([article, flow, grid].map(element => getComputedStyle(element).getPropertyValue('margin-trim')))
    .toEqual(['block', 'block', 'block'])
  expect(receive).toHaveBeenCalledWith(article)
  expect([...componentBoundaries].slice(before).map(boundary => boundary.componentName))
    .toEqual(['Article', 'Block', 'Flow', 'Block', 'Grid', 'Block'])
  dispose()
  dispose = undefined
  expect(componentBoundaries.size).toBe(before)
})
