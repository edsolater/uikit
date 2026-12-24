/**
 * 共享排列、导航与反馈的浏览器行为验证。
 *
 * 检查来源更新、实际布局与链接状态，不绑定样式编译的内部表示。
 *
 * 保护组合时的原生语义和各实例之间的隔离。
 */
import { Button } from '../Button/Button'
import type { ButtonController } from '../Button/Button.prop'
import { buttonGap } from '../Button/Button.style'
import { cssTokenName } from '@/style-system/token/css'
import { Container } from '../Container/Container'
import { Content } from '../Content/Content'
import { Grid } from '../Grid/Grid'
import { Page } from '../Page/Page'
import { UIKitRoot } from '../UIKitRoot/UIKitRoot'
import { NavigationRegion } from '../NavigationRegion/NavigationRegion'
import { afterEach, expect, test, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import '../../../css/uikit-root.css'
import { createState, render, val, type Val } from '@/foundation'
import { absolute, fixed } from '../../plugins/kits/position/position'
import { clickable } from '../../plugins/kits/clickable/clickable'
import { cssRoot } from '@/style-system'
import { DirectionSwitchingExample } from './examples/direction-switching'
import { Flex } from './Flex'
import { flexGap } from './Flex.style'
import { Field } from '../Field/Field'
import { Label } from '../Label/Label'
import { Input } from '../Input/Input'
import type { FlexController, FlexProps } from './Flex.prop'
import { MessageBoard } from '../MessageBoard/MessageBoard'
import { Link } from '../Link/Link'
import { componentBoundaries } from '../../tools/kit'

let dispose: (() => void) | undefined
let host: HTMLElement
let style: HTMLStyleElement
afterEach(() => {
  dispose?.()
  host?.remove()
  style?.remove()
})

test('视口页面在宽屏为双区保留独立滚动，窄屏按内容自然展开', async () => {
  await page.viewport(1080, 720)
  host = document.body.appendChild(document.createElement('div'))
  const entries = Array.from({ length: 45 }, (_, index) => <div>条目 {index}</div>)
  dispose = render(() => (
    <UIKitRoot>
      <Page $viewport>
        <div>导航</div>
        <Grid $columns={2} $fill>
          <Flex $col>
            <div>对话标题</div>
            <Flex id="bounded-transcript" $col $grow $overflowY="auto">{entries}</Flex>
            <div>输入区</div>
          </Flex>
          <Flex id="bounded-detail" $col $overflowY="auto">
            {Array.from({ length: 50 }, (_, index) => <div>岗位信息 {index}</div>)}
          </Flex>
        </Grid>
      </Page>
    </UIKitRoot>
  ), host)

  const transcript = host.querySelector<HTMLElement>('#bounded-transcript')!
  const detail = host.querySelector<HTMLElement>('#bounded-detail')!
  expect(detail.getBoundingClientRect().left).toBeGreaterThan(transcript.getBoundingClientRect().right)
  expect(transcript.scrollHeight).toBeGreaterThan(transcript.clientHeight)
  expect(detail.scrollHeight).toBeGreaterThan(detail.clientHeight)
  transcript.scrollTop = 150
  expect(transcript.scrollTop).toBe(150)
  expect(detail.scrollTop).toBe(0)
  try {
    await page.viewport(390, 720)
    await expect.poll(() => detail.getBoundingClientRect().top).toBeGreaterThan(transcript.getBoundingClientRect().bottom)
    expect(transcript.scrollHeight).toBe(transcript.clientHeight)
    expect(detail.scrollHeight).toBe(detail.clientHeight)
  } finally {
    await page.viewport(1024, 768)
  }
})

test('Flex 横排换行和纵排由 gap 排列，只清零流内直系子项的外边距', async () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  host.appendChild(document.createElement('style')).textContent = `
    .layout-item { margin-block: 3px; margin-inline: 5px }
    .layout-wrap-item { flex: 0 0 30px; block-size: 20px }
    .layout-item-spaced .layout-wrap-item { margin-block: 21px; margin-inline: 13px }
  `
  const target = host.appendChild(document.createElement('div'))
  const gap = createState<string | undefined>()
  dispose = render(() => (
    <>
      <div id="root">
        <Flex id="column-flex" $col>
          <div class="layout-item"><div class="layout-item">内容内部</div></div>
          <div class="layout-item">另一项</div>
        </Flex>
      </div>
      <Flex id="wrapped-flex" $width="84px" $gap={gap}>
        <div class="layout-item layout-wrap-item" />
        <div class="layout-item layout-wrap-item" />
        <div class="layout-item layout-wrap-item" />
      </Flex>
      <div class="layout-item">独立内容</div>
    </>
  ), target)

  const defaultGap = parseFloat(getComputedStyle(document.documentElement).fontSize)
  const flex = target.querySelector('#column-flex')!
  const [first, second] = flex.children
  expect(second!.getBoundingClientRect().top - first!.getBoundingClientRect().bottom).toBeCloseTo(defaultGap)
  expect(getComputedStyle(first!).margin).toBe('0px')
  expect(getComputedStyle(first!.firstElementChild!).marginBlock).toBe('3px')
  expect(getComputedStyle(first!.firstElementChild!).marginInline).toBe('5px')
  expect(getComputedStyle(target.lastElementChild!).marginBlock).toBe('3px')

  const wrapped = target.querySelector('#wrapped-flex')!
  const distances = () => {
    const [left, right, nextRow] = [...wrapped.children].map(item => item.getBoundingClientRect())
    return [right!.left - left!.right, nextRow!.top - left!.bottom]
  }
  expect(distances()).toEqual([defaultGap, defaultGap])
  target.classList.add('layout-item-spaced')
  expect(distances()).toEqual([defaultGap, defaultGap])

  gap.set('compact')
  await expect.poll(() => distances()[0]).toBeLessThan(defaultGap)
  const [compactColumnGap, compactRowGap] = distances()
  expect(compactColumnGap).toBeGreaterThan(0)
  expect(compactRowGap).toBe(compactColumnGap)
  gap.set('0px')
  await expect.poll(distances).toEqual([0, 0])
})

test('布局容器与内容流保留对话框居中和弹出层的锚点距离', () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => (
    <>
      <Container />
      <Flex />
      <Grid />
      <Content />
    </>
  ), host)

  host.appendChild(document.createElement('style')).textContent = `
    dialog { margin: auto; width: 80px; height: 60px }
    [popover] { margin: 7px }
  `
  const layouts = host.querySelectorAll('.Container, .Flex, .Grid, .Content')
  expect(layouts.length).toBe(4)
  for (const layout of layouts) {
    const dialog = layout.appendChild(document.createElement('dialog'))
    const popover = layout.appendChild(document.createElement('div'))
    popover.popover = 'manual'
    dialog.showModal()
    const rect = dialog.getBoundingClientRect()
    expect(Math.abs(rect.left + rect.right - document.documentElement.clientWidth)).toBeLessThanOrEqual(1)
    expect(Math.abs(rect.top + rect.bottom - document.documentElement.clientHeight)).toBeLessThanOrEqual(1)
    dialog.close()
    popover.showPopover()
    expect(getComputedStyle(popover).margin).toBe('7px')
    popover.hidePopover()
    expect(getComputedStyle(popover).margin).toBe('7px')
  }
})

test('Container 向后代提供尺寸，嵌套的 Flex 和 Grid 仍由内容撑宽', () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  host.style.width = '320px'
  dispose = render(() => (
    <Container class="query-space">
      <Flex>
        <Grid><div class="query-item" /></Grid>
        <Flex><div class="query-item" /></Flex>
      </Flex>
    </Container>
  ), host)
  host.appendChild(document.createElement('style')).textContent = `
    .query-space > .Flex { margin: 8px }
    @container (inline-size = 320px) { .query-item { width: 25cqi } }
  `
  const row = host.querySelector('.query-space > .Flex')!
  expect(row.matches('.Flex.Container')).toBe(true)
  expect(row.firstElementChild!.matches('.Grid.Container')).toBe(true)
  expect(getComputedStyle(row).margin).toBe('0px')
  expect(row.children.length).toBe(2)
  for (const item of row.children) {
    expect(item.getBoundingClientRect().width).toBe(80)
  }
})

test('定位插件保留独立外边距，数字偏移响应更新，普通同级仍由布局管理', async () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  const left = createState(12)
  dispose = render(() => (
    <Grid>
      <Button class="position-test" use={absolute({ left, top: '1rem', zIndex: 3 })}>关闭</Button>
      <Content><Flex class="position-test" use={fixed({ inset: 0, insetInlineStart: 5 })} /></Content>
      <Flex class="position-test" />
    </Grid>
  ), host)
  host.appendChild(document.createElement('style')).textContent = '.position-test { margin: 7px }'
  const button = host.querySelector<HTMLElement>('[data-plugin~="absolute"]')!
  const bar = host.querySelector<HTMLElement>('[data-plugin~="fixed"]')!
  expect(button.getAttribute('data-plugin')!.split(' ').sort()).toEqual([
    'absolute', 'clickable', 'focusable', 'hoverable',
  ])
  expect(bar.getAttribute('data-plugin')).toBe('fixed')
  expect(getComputedStyle(button).position).toBe('absolute')
  expect(getComputedStyle(button).margin).toBe('7px')
  expect(button.style.top).toBe('1rem')
  expect(button.style.zIndex).toBe('3')
  expect(button.style.left).toBe('12px')
  left.set(20)
  await expect.poll(() => button.style.left).toBe('20px')
  expect(getComputedStyle(bar).position).toBe('fixed')
  expect(getComputedStyle(bar).marginInline).toBe('7px')
  expect(bar.style.insetInlineStart).toBe('5px')
  expect(bar.style.top).toBe('0px')
  expect(getComputedStyle(host.querySelector('.Grid > .Flex')!).margin).toBe('0px')
})

test('紧密字段由组件决定，间距切回自动或清空时恢复当前共享默认且不污染邻项', async () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  const gap = createState<string | undefined>('23px')
  const original = flexGap.default
  dispose = render(() => <>
    <Flex $col $gap={gap}><span>第一项</span><span>第二项</span></Flex>
    <Flex $col><span>邻项一</span><span>邻项二</span></Flex>
    <Field id="semantic-field"><Label>字段</Label><Input /></Field>
  </>, host)
  const [first, neighbor, field] = [...host.children] as HTMLElement[]
  const defaultGap = getComputedStyle(neighbor).gap
  const fieldGap = getComputedStyle(field).gap
  try {
    expect(getComputedStyle(first).gap).toBe('23px')
    expect(parseFloat(fieldGap)).toBeLessThan(parseFloat(defaultGap))
    gap.set('compact')
    await expect.poll(() => getComputedStyle(first).gap).toBe(fieldGap)
    expect(getComputedStyle(neighbor).gap).toBe(defaultGap)
    gap.set('auto')
    await expect.poll(() => getComputedStyle(first).gap).toBe(defaultGap)
    expect(first.style.getPropertyValue(cssTokenName(flexGap))).toBe('')
    flexGap.default = '2rem'
    cssRoot.mount()
    await expect.poll(() => getComputedStyle(first).gap).toBe(getComputedStyle(neighbor).gap)
    expect(parseFloat(getComputedStyle(first).gap)).toBeGreaterThan(parseFloat(defaultGap))
    expect(getComputedStyle(field).gap).toBe(fieldGap)
    gap.set('compact')
    await expect.poll(() => getComputedStyle(first).gap).toBe(fieldGap)
    gap.set(undefined)
    await expect.poll(() => getComputedStyle(first).gap).toBe(getComputedStyle(neighbor).gap)
    expect(first.style.getPropertyValue(cssTokenName(flexGap))).toBe('')
    await userEvent.click(field.querySelector('label')!)
    expect(document.activeElement).toBe(field.querySelector('input'))
  } finally {
    flexGap.default = original
  }
})

/**
 * 从浏览器截图读取间隙中的实际绘制像素。
 */
async function readPaintedPixel(element: HTMLElement, x: number, y: number) {
  const image = new Image()
  image.src = `data:image/png;base64,${await page.screenshot({ element, save: false })}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = element.clientWidth
  canvas.height = element.clientHeight
  const context = canvas.getContext('2d')!
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return Array.from(context.getImageData(Math.floor(x), Math.floor(y), 1, 1).data)
}

test('Flex 在原生行列间隙绘线，清空各实例只移除线条', async () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  const rowRule = createState<string | undefined>('4px solid red')
  const columnRule = createState<string | undefined>('4px solid blue')
  dispose = render(
    () => (
      <>
        <Flex $col $width="280px" $gap="20px" $rowRule={rowRule} style={{ 'background-color': 'white' }}>
          <Button>配送</Button>
          <Button>付款</Button>
        </Flex>
        <Flex $width="280px" $gap="20px" $columnRule={columnRule} style={{ 'background-color': 'white' }}>
          <Button>收货</Button>
          <Button>开票</Button>
        </Flex>
      </>
    ),
    host,
  )

  const column = host.querySelectorAll<HTMLElement>('.Flex')[0]!
  const row = host.querySelectorAll<HTMLElement>('.Flex')[1]!
  expect([...column.children].map(element => element.tagName)).toEqual(['BUTTON', 'BUTTON'])
  expect([...row.children].map(element => element.tagName)).toEqual(['BUTTON', 'BUTTON'])
  expect(getComputedStyle(column).getPropertyValue('column-rule-style')).toBe('none')
  expect(getComputedStyle(row).getPropertyValue('row-rule-style')).toBe('none')

  const delivery = column.children[0]!.getBoundingClientRect()
  const payment = column.children[1]!.getBoundingClientRect()
  const receipt = row.children[0]!.getBoundingClientRect()
  const invoice = row.children[1]!.getBoundingClientRect()
  expect(payment.top - delivery.bottom).toBeCloseTo(20)
  expect(invoice.left - receipt.right).toBeCloseTo(20)
  const rowGapCenter = (delivery.bottom + payment.top) / 2 - column.getBoundingClientRect().top
  const columnGapCenter = (receipt.right + invoice.left) / 2 - row.getBoundingClientRect().left
  expect(await readPaintedPixel(column, column.clientWidth / 2, rowGapCenter)).toEqual([255, 0, 0, 255])
  expect(await readPaintedPixel(row, columnGapCenter, row.clientHeight / 2)).toEqual([0, 0, 255, 255])

  rowRule.set(undefined)
  await expect.poll(() => getComputedStyle(column).getPropertyValue('row-rule-style')).toBe('none')
  expect(await readPaintedPixel(column, column.clientWidth / 2, rowGapCenter)).toEqual([255, 255, 255, 255])
  expect(await readPaintedPixel(row, columnGapCenter, row.clientHeight / 2)).toEqual([0, 0, 255, 255])
  columnRule.set(undefined)
  await expect.poll(() => getComputedStyle(row).getPropertyValue('column-rule-style')).toBe('none')
  expect(await readPaintedPixel(row, columnGapCenter, row.clientHeight / 2)).toEqual([255, 255, 255, 255])
  expect([...column.children].map(element => element.getBoundingClientRect().toJSON()))
    .toEqual([delivery.toJSON(), payment.toJSON()])
  expect([...row.children].map(element => element.getBoundingClientRect().toJSON()))
    .toEqual([receipt.toJSON(), invoice.toJSON()])
})

test('固定高度内容流保留区域尺寸并允许滚动阅读全部内容', () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => <DirectionSwitchingExample />, host)
  const region = host.querySelector<HTMLElement>(
    '[aria-label="交班记录"]',
  )!
  expect(region.getBoundingClientRect().height).toBe(128)
  expect(getComputedStyle(region).overflowY).toBe('auto')
  expect(getComputedStyle(region).getPropertyValue('row-rule-style')).toBe('solid')
  expect(region.scrollHeight).toBeGreaterThan(region.clientHeight)
  region.scrollTop = region.scrollHeight
  expect(region.scrollTop).toBeGreaterThan(0)
})

test('显式方向快捷保持来源优先级和实际输入顺序，横排不残留纵排配套规则', () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  dispose = render(
    () => (
      <>
        <Flex $direction="column" $row />
        <Flex $direction="row" $styleConfig={{ $col: true }} />
        <Flex $col $row />
        <Flex $row $col />
        <Flex $col $row $styleConfig={{ $row: true, $col: true }} />
        <Flex $row $col $styleConfig={{ $col: true, $row: true }} />
        <Flex $col $styleConfig={{ $col: false }} />
        <Flex $direction="column" $styleConfig={{ $row: false }} />
        <Flex $col $styleConfig={{ $direction: undefined }} />
        <Flex $styleConfig={{ $col: true, $row: true }} />
      </>
    ),
    host,
  )
  const expected = [
    'column',
    'column',
    'row',
    'column',
    'column',
    'row',
    'row',
    'column',
    'row',
    'row',
  ]
  for (const [index, element] of [...host.children].entries()) {
    const computed = getComputedStyle(element)
    const column = expected[index] === 'column'
    expect([
      computed.flexDirection,
      computed.flexWrap,
      computed.alignItems,
    ]).toEqual(
      column ? ['column', 'nowrap', 'normal'] : ['row', 'wrap', 'center'],
    )
  }
})

test('快捷Source和显式顺序持续更新，Controller替换或清空保持节点及实例边界', async () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  const column = createState<boolean | undefined>(true)
  const explicit = createState<Val<FlexProps['$styleConfig']>>()
  const boundaries = componentBoundaries.size
  let controller!: FlexController
  dispose = render(
    () => (
      <Flex
        $col={column}
        $styleConfig={explicit}
        ref={value => {
          controller = value
        }}
      >
        <Flex>后代内容</Flex>
      </Flex>
    ),
    host,
  )
  const root = host.firstElementChild!
  const child = root.firstElementChild!
  expect(getComputedStyle(root).flexDirection).toBe('column')
  expect(getComputedStyle(child).flexDirection).toBe('row')
  expect([...componentBoundaries].slice(boundaries).map(boundary => boundary.componentName))
    .toEqual(['Flex', 'Container', 'Flex', 'Container'])
  column.set(false)
  await expect.poll(() => getComputedStyle(root).flexDirection).toBe('row')
  column.set(true)
  await expect.poll(() => getComputedStyle(root).flexDirection).toBe('column')
  explicit.set({ $row: true })
  await expect.poll(() => getComputedStyle(root).flexDirection).toBe('row')
  explicit.set({ $row: true, $col: true })
  await expect.poll(() => getComputedStyle(root).flexDirection).toBe('column')
  explicit.set({ $col: true, $row: true })
  await expect.poll(() => getComputedStyle(root).flexDirection).toBe('row')
  controller.props('$styleConfig').set({ $col: true })
  await expect.poll(() => getComputedStyle(root).flexDirection).toBe('column')
  controller.props('$styleConfig').set(undefined)
  await expect.poll(() => getComputedStyle(root).flexDirection).toBe('row')
  expect(getComputedStyle(root).flexWrap).toBe('wrap')
  expect(getComputedStyle(root).alignItems).toBe('center')
  expect(host.firstElementChild).toBe(root)
  expect(root.firstElementChild).toBe(child)
  dispose()
  dispose = undefined
  expect(componentBoundaries.size).toBe(boundaries)
})

test('导航地标、当前链接和反馈语义持续反映来源，列数确实控制布局', async () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  const current = createState(false)
  const tone = createState<'info' | 'error'>('info')
  const columns = createState<1 | 2 | 3>(1)
  dispose = render(
    () => (
      <NavigationRegion label="应用切换">
        <Grid $columns={columns}>
          <Link href="/target" htmlProps={{ 'aria-current': val(current) ? 'page' : undefined }} openInNewTab>
            目标
          </Link>
          <MessageBoard tone={tone}>反馈</MessageBoard>
        </Grid>
      </NavigationRegion>
    ),
    host,
  )
  const layout = host.querySelector<HTMLElement>('.Grid')!
  expect(host.querySelector('nav')!.getAttribute('aria-label')).toBe('应用切换')
  expect(host.querySelector('a')?.getAttribute('href')).toBe('/target')
  expect(host.querySelector('a')?.target).toBe('_blank')
  expect(host.querySelector('a')?.rel).toBe('noopener noreferrer')
  expect(host.querySelector('[role="status"]')).not.toBeNull()
  current.set(true)
  tone.set('error')
  columns.set(2)
  await expect.poll(() => getComputedStyle(layout).display).toBe('grid')
  await expect
    .poll(() => host.querySelector('a')?.getAttribute('aria-current'))
    .toBe('page')
  await expect
    .poll(() => host.querySelector('[role="alert"]')?.textContent)
    .toBe('反馈')
  await expect
    .poll(() => getComputedStyle(layout).gridTemplateColumns.split(' ').length)
    .toBe(innerWidth < 768 ? 1 : 2)
})

test('顺序流与独立分栏可组合，窄屏收为单列且嵌套方向不继承', async () => {
  await page.viewport(1024, 768)
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  const columns = createState<1 | 2 | 3>(2)
  const direction = createState<'row' | 'column'>('column')
  dispose = render(
    () => (
      <Grid $columns={columns}>
        <Flex $direction={direction}>
          <Flex>内层内容</Flex>
          <Flex>第二项</Flex>
        </Flex>
        <Flex>另一列</Flex>
      </Grid>
    ),
    host,
  )
  const grid = host.querySelector<HTMLElement>('.Grid')!
  const [outer, inner] = host.querySelectorAll<HTMLElement>('.Flex')
  expect(getComputedStyle(grid).gridTemplateColumns.split(' ')).toHaveLength(2)
  expect(getComputedStyle(outer!).flexDirection).toBe('column')
  expect(getComputedStyle(outer!).flexWrap).toBe('nowrap')
  expect(getComputedStyle(outer!).alignItems).toBe('normal')
  expect(getComputedStyle(inner!).flexDirection).toBe('row')
  expect(getComputedStyle(inner!).flexWrap).toBe('wrap')
  expect(getComputedStyle(inner!).alignItems).toBe('center')
  expect(getComputedStyle(outer!).gap).toBe('16px')
  expect(outer!.hasAttribute('data-direction')).toBe(false)
  direction.set('row')
  columns.set(3)
  await expect.poll(() => getComputedStyle(outer!).flexDirection).toBe('row')
  await expect.poll(() => getComputedStyle(outer!).flexWrap).toBe('wrap')
  expect(getComputedStyle(outer!).alignItems).toBe('center')
  expect(outer!.style.length).toBe(0)
  expect(getComputedStyle(inner!).flexDirection).toBe('row')
  await expect
    .poll(() => getComputedStyle(grid).gridTemplateColumns.split(' ').length)
    .toBe(3)
  await page.viewport(390, 844)
  await expect
    .poll(() => getComputedStyle(grid).gridTemplateColumns.split(' ').length)
    .toBe(1)
  await page.viewport(1024, 768)
})

test('反馈语气动态更换边框颜色，内层默认反馈不继承外层语气', async () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  const tone = createState<'info' | 'error' | 'success' | 'warning'>('info')
  dispose = render(
    () => (
      <MessageBoard tone={tone}>
        <MessageBoard>内层反馈</MessageBoard>
      </MessageBoard>
    ),
    host,
  )
  const [outer, inner] = host.querySelectorAll<HTMLElement>('.MessageBoard')
  const initialColor = getComputedStyle(inner!).borderTopColor
  expect(outer?.getAttribute('role')).toBe('status')
  for (const [next, expected] of [
    ['error', 'rgb(220, 38, 38)'],
    ['success', 'rgb(22, 163, 74)'],
    ['warning', 'rgb(217, 119, 6)'],
  ] satisfies Array<['error' | 'success' | 'warning', string]>) {
    tone.set(next)
    await expect
      .poll(() => getComputedStyle(outer!).borderTopColor)
      .toBe(expected)
    expect(getComputedStyle(inner!).borderTopColor).toBe(initialColor)
    expect(getComputedStyle(outer!).borderTopWidth).toBe('1px')
    expect(outer?.getAttribute('role')).toBe(next === 'error' ? 'alert' : 'status')
    expect(inner?.getAttribute('role')).toBe('status')
  }
  tone.set('info')
  await expect
    .poll(() => getComputedStyle(outer!).borderTopColor)
    .toBe(initialColor)
})

test('固定列、内容列和自动填充持续消费来源，内层布局不继承宿主宽度与列数', async () => {
  await page.viewport(1024, 768)
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  const width = createState<string | undefined>('420px')
  const grow = createState<boolean | undefined>(false)
  const label = createState('固定分栏')
  const columns = createState<number | string>(3)
  dispose = render(
    () => (
      <Flex>
        <Flex label={label} $direction="column" $width={width} $grow={grow}>
          <Grid $columns={columns} $responsive={false} label="内容列">
            <Grid>
              <Flex>嵌套一列</Flex>
            </Grid>
            <Flex>第二项</Flex>
            <Flex>第三项</Flex>
          </Grid>
        </Flex>
      </Flex>
    ),
    host,
  )
  const [outer, container, inner] = host.querySelectorAll<HTMLElement>('.Flex')
  const [grid, nested] = host.querySelectorAll<HTMLElement>('.Grid')
  expect(getComputedStyle(container!).width).toBe('420px')
  expect(getComputedStyle(nested!).gridTemplateColumns.split(' ')).toHaveLength(
    1,
  )
  expect(getComputedStyle(inner!).width).not.toBe('420px')
  width.set('360px')
  label.set('已更新')
  await expect.poll(() => getComputedStyle(container!).width).toBe('360px')
  await expect.poll(() => container!.getAttribute('aria-label')).toBe('已更新')
  await page.viewport(390, 844)
  await expect
    .poll(() => getComputedStyle(grid!).gridTemplateColumns.split(' ').length)
    .toBe(3)
  columns.set('repeat(8, max-content)')
  await expect
    .poll(() => getComputedStyle(grid!).gridTemplateColumns.split(' ').length)
    .toBe(8)
  columns.set('repeat(auto-fit, minmax(100px, 1fr))')
  await expect
    .poll(() => getComputedStyle(grid!).gridTemplateColumns.split(' ').length)
    .toBe(3)
  width.set(undefined)
  grow.set(true)
  await expect.poll(() => getComputedStyle(container!).flexGrow).toBe('1')
  expect(container!.hasAttribute('data-grow')).toBe(false)
  grow.set(false)
  await expect.poll(() => getComputedStyle(container!).flexGrow).toBe('0')
  expect(container!.style.getPropertyValue('--flex-flex')).toBe('')
  grow.set(true)
  await expect.poll(() => getComputedStyle(container!).flexGrow).toBe('1')
  grow.set(undefined)
  await expect.poll(() => getComputedStyle(container!).flexGrow).toBe('0')
  expect(container!.style.getPropertyValue('--flex-flex')).toBe('')
  expect(getComputedStyle(outer!).flexWrap).toBe('wrap')
  await page.viewport(1024, 768)
})

test('主题链接有可辨颜色，当前页标记由调用方提供，悬停时出现下划线', async () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  const href = createState('/first')
  dispose = render(() => <Link href={href} htmlProps={{ 'aria-current': 'page' }}>读取结果</Link>, host)
  const link = host.querySelector<HTMLAnchorElement>('a')!
  const plain = getComputedStyle(link)
  expect(plain.textDecorationLine).toBe('none')
  expect(plain.color).not.toBe(getComputedStyle(host).color)
  expect(CSS.supports('color', plain.color)).toBe(true)
  href.set('/second')
  await expect.poll(() => link.getAttribute('href')).toBe('/second')
  await userEvent.hover(link)
  await expect
    .poll(() => getComputedStyle(link).textDecorationLine)
    .toBe('underline')
  expect(CSS.supports('color', getComputedStyle(link).color)).toBe(true)
})

/** 通用配置与字段来源必须连接到同一实例，不能只支持初始快照。 */
test('样式配置可整体替换，字段来源持续更新且不会泄漏到子根', async () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  const gap = createState('12px')
  const input = createState<Val<FlexProps['$styleConfig']>>({
    $gap: gap,
    $direction: 'column',
  })
  let controller: FlexController
  dispose = render(
    () => (
      <Flex
        $styleConfig={input}
        ref={value => {
          controller = value
        }}
      >
        <Flex>内部内容</Flex>
      </Flex>
    ),
    host,
  )
  const [outer, inner] = host.querySelectorAll<HTMLElement>('.Flex')
  expect(getComputedStyle(outer!).gap).toBe('12px')
  expect(getComputedStyle(outer!).flexDirection).toBe('column')
  expect(getComputedStyle(inner!).flexDirection).toBe('row')
  expect(getComputedStyle(inner!).gap).toBe('16px')
  gap.set('20px')
  await expect.poll(() => getComputedStyle(outer!).gap).toBe('20px')
  input.set({ $gap: '24px', $direction: 'row' })
  await expect.poll(() => getComputedStyle(outer!).gap).toBe('24px')
  await expect.poll(() => getComputedStyle(outer!).flexDirection).toBe('row')
  controller!.props('$styleConfig').set({ $gap: '32px', $direction: 'column' })
  await expect.poll(() => getComputedStyle(outer!).gap).toBe('32px')
  await expect.poll(() => getComputedStyle(outer!).flexDirection).toBe('column')
  controller!.props('$styleConfig').set(undefined)
  await expect.poll(() => getComputedStyle(outer!).gap).toBe('16px')
  await expect.poll(() => getComputedStyle(outer!).flexDirection).toBe('row')
  expect(getComputedStyle(outer!).flexWrap).toBe('wrap')
  expect(getComputedStyle(outer!).alignItems).toBe('center')
  expect(getComputedStyle(inner!).gap).toBe('16px')
  expect(outer!.style.length).toBe(0)
  expect(outer!.hasAttribute('data-direction')).toBe(false)
  expect(outer!.hasAttribute('data-grow')).toBe(false)
})

test('不提供样式配置时直接采用组件默认效果，不写实例覆盖', () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  host.style.width = '480px'
  dispose = render(() => <Flex>默认内容</Flex>, host)
  const flex = host.querySelector<HTMLElement>('.Flex')!
  const computed = getComputedStyle(flex)
  expect(flex.style.length).toBe(0)
  expect(flex.hasAttribute('data-direction')).toBe(false)
  expect(flex.hasAttribute('data-grow')).toBe(false)
  expect(computed.width).toBe('480px')
  expect(computed.gap).toBe('16px')
  expect(computed.getPropertyValue('row-rule-style')).toBe('none')
  expect(computed.getPropertyValue('column-rule-style')).toBe('none')
  expect(computed.flexDirection).toBe('row')
  expect(computed.flexWrap).toBe('wrap')
  expect(computed.alignItems).toBe('center')
  expect(computed.flexGrow).toBe('0')
})

/** 真实示例应通过公开样式输入交互，保持按钮及排列主体身份。 */
test('示例切换动作方向并保留原有组件节点', async () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => <DirectionSwitchingExample />, host)
  const actions = host.querySelectorAll<HTMLElement>('.Flex')[1]!
  const button = actions.querySelector('button')
  expect(getComputedStyle(actions).flexDirection).toBe('row')
  await userEvent.click(page.getByRole('button', { name: '切换排列方向' }))
  await expect
    .poll(() => getComputedStyle(actions).flexDirection)
    .toBe('column')
  expect(actions.querySelector('button')).toBe(button)
  await userEvent.click(page.getByRole('button', { name: '切换排列方向' }))
  await expect.poll(() => getComputedStyle(actions).flexDirection).toBe('row')
  expect(actions.querySelector('button')).toBe(button)
  expect(actions.hasAttribute('data-direction')).toBe(false)
})

/** Button 的样式解释只覆盖当前实例，其他按钮继续采用 Token 默认。 */
test('按钮间距配置支持来源与控制器替换，清空不修改共享默认', async () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  const gap = createState('12px')
  const original = buttonGap.default
  let controller!: ButtonController
  dispose = render(
    () => (
      <>
        <Button
          $gap={gap}
          ref={value => {
            controller = value
          }}
        >
          第一项
        </Button>
        <Button>第二项</Button>
      </>
    ),
    host,
  )
  const [first, second] = host.querySelectorAll<HTMLButtonElement>('button')
  const defaultGap = getComputedStyle(second!).gap
  expect(getComputedStyle(first!).gap).toBe('12px')
  gap.set('20px')
  await expect.poll(() => getComputedStyle(first!).gap).toBe('20px')
  controller.props('$styleConfig').set({ $gap: '32px' })
  await expect.poll(() => getComputedStyle(first!).gap).toBe('32px')
  expect(getComputedStyle(second!).gap).toBe(defaultGap)
  controller.props('$styleConfig').set(undefined)
  await expect.poll(() => getComputedStyle(first!).gap).toBe(defaultGap)
  expect(first!.style.getPropertyValue(cssTokenName(buttonGap))).toBe('')
  expect(buttonGap.default).toBe(original)
})

/** Flex 继承的原生声明必须到达同一根，不只存在于类型。 */
test('声明式 Flex 转交 Piv 字段与能力，来源和控制器沿原消费链更新', async () => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  const id = createState('flex-native-first')
  const className = createState('flex-native-first-class')
  const title = createState('初始标题')
  const click = vi.fn()
  let element!: HTMLDivElement
  let controller!: FlexController
  dispose = render(
    () => (
      <Flex
        as="div"
        id={id}
        class={className}
        htmlProps={{ title }}
        style={{ 'padding-left': '7px' }}
        on={{ click }}
        shadowProps={{
          class: 'flex-native-shadow',
          htmlProps: { 'data-shadow': '补充' },
        }}
        use={clickable({ tabIndex: 4 })}
        domRef={value => {
          element = value
        }}
        ref={value => {
          controller = value
        }}
      >
        原生内容
      </Flex>
    ),
    host,
  )
  expect(element).toBe(host.firstElementChild)
  expect(element.tagName).toBe('DIV')
  expect(element.id).toBe('flex-native-first')
  expect(element.classList.contains('Flex')).toBe(true)
  expect(element.classList.contains('flex-native-shadow')).toBe(true)
  expect(element.classList.contains('flex-native-first-class')).toBe(true)
  expect(element.title).toBe('初始标题')
  expect(element.getAttribute('data-shadow')).toBe('补充')
  expect(element.style.paddingLeft).toBe('7px')
  expect(element.tabIndex).toBe(4)
  element.click()
  expect(click).toHaveBeenCalledTimes(1)
  id.set('flex-native-next')
  className.set('flex-native-next-class')
  title.set('更新标题')
  await expect.poll(() => element.id).toBe('flex-native-next')
  await expect
    .poll(() => element.classList.contains('flex-native-next-class'))
    .toBe(true)
  await expect.poll(() => element.title).toBe('更新标题')
  controller.props('id').set('flex-native-controlled')
  controller.props('children').set('控制器内容')
  await expect.poll(() => element.id).toBe('flex-native-controlled')
  await expect.poll(() => element.textContent).toBe('控制器内容')
  expect(element).toBe(host.firstElementChild)
  expect(Object.hasOwn(controller.props, 'ref')).toBe(false)
})
