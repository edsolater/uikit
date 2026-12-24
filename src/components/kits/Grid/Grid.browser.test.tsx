/**
 * Grid 样式配置与窄屏布局的浏览器验证。
 *
 * 核对动态列模板与响应布局的组合，不让实例覆盖压过媒体规则。
 *
 * 列模板的来源与实际布局应在切换时持续保持一致。
 */
import { expect, test } from 'vitest'
import { page } from 'vitest/browser'
import { createState, render } from '@/foundation'
import { cssRoot } from '@/style-system'
import { Button } from '../Button/Button'
import { Card } from '../Card/Card'
import { Flex } from '../Flex/Flex'
import { Text } from '../Text/Text'
import { UIKitRoot } from '../UIKitRoot/UIKitRoot'
import { Grid } from './Grid'

test('窄屏默认退列，固定布局持续读取模板，恢复响应布局后重新退列', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const columns = createState(3)
  const responsive = createState<boolean | undefined>()
  const dispose = render(
    () => (
      <Grid $columns={columns} $responsive={responsive}>
        <span>甲</span>
        <span>乙</span>
        <span>丙</span>
        <span>丁</span>
      </Grid>
    ),
    host,
  )
  const grid = host.firstElementChild!
  /**
   * 读取浏览器最终解析的轨道数量，不依赖 Token 的输出名称。
   */
  const columnCount = () =>
    getComputedStyle(grid).gridTemplateColumns.split(' ').length
  try {
    await page.viewport(480, 768)
    await expect.poll(columnCount).toBe(1)
    columns.set(4)
    await expect.poll(columnCount).toBe(1)
    responsive.set(false)
    await expect.poll(columnCount).toBe(4)
    columns.set(2)
    await expect.poll(columnCount).toBe(2)
    responsive.set(true)
    await expect.poll(columnCount).toBe(1)
    await page.viewport(1024, 768)
    await expect.poll(columnCount).toBe(2)
  } finally {
    dispose()
    host.remove()
    style.remove()
    await page.viewport(1024, 768)
  }
})

test('网格两行两列只用 gap 分隔，改变直系子项外边距不改变轨道间距', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const authored = document.head.appendChild(document.createElement('style'))
  authored.textContent = `
    .grid-gap-item { block-size: 20px; margin-block: 3px; margin-inline: 5px; }
    .grid-gap-spaced .Grid > .grid-gap-item { margin-block: 21px; margin-inline: 13px; }
  `
  const gap = createState<string | undefined>()
  const dispose = render(() => (
    <UIKitRoot>
      <Grid $columns={2} $responsive={false} $gap={gap}>
        <div class="grid-gap-item"><span class="grid-gap-item">内容内部</span></div>
        <div class="grid-gap-item">乙</div>
        <div class="grid-gap-item">丙</div>
        <div class="grid-gap-item">丁</div>
      </Grid>
    </UIKitRoot>
  ), host)

  try {
    const grid = host.querySelector('.Grid')!
    const distances = () => {
      const [left, right, nextRow] = [...grid.children].map(item => item.getBoundingClientRect())
      return [right!.left - left!.right, nextRow!.top - left!.bottom]
    }
    const defaultGap = parseFloat(getComputedStyle(document.documentElement).fontSize)
    expect(distances()).toEqual([defaultGap, defaultGap])
    host.classList.add('grid-gap-spaced')
    expect(distances()).toEqual([defaultGap, defaultGap])
    expect(getComputedStyle(grid.firstElementChild!.firstElementChild!).marginBlock).toBe('3px')
    expect(getComputedStyle(grid.firstElementChild!.firstElementChild!).marginInline).toBe('5px')
    gap.set('19px')
    await expect.poll(distances).toEqual([19, 19])
    gap.set('0px')
    await expect.poll(distances).toEqual([0, 0])
  } finally {
    dispose()
    host.remove()
    authored.remove()
  }
})

test('网格卡片的间距与卡片内的说明和操作间距互不干预', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const gridGap = createState('20px')
  const actionGap = createState('9px')
  const dispose = render(() => (
    <UIKitRoot>
      <Grid $columns={2} $responsive={false} $gap={gridGap} style={{ 'inline-size': '500px' }}>
        <Card>
          <Text>资料来源。</Text>
          <Text>更新周期。</Text>
        </Card>
        <Card>
          <Flex $gap={actionGap}>
            <Button>保存</Button>
            <Button>取消</Button>
          </Flex>
        </Card>
      </Grid>
    </UIKitRoot>
  ), host)

  try {
    const [information, actions] = host.querySelectorAll('.Card')
    const [source, period] = information.querySelectorAll('p')
    const [save, cancel] = actions.querySelectorAll('button')
    const distances = () => ({
      cards: actions.getBoundingClientRect().left - information.getBoundingClientRect().right,
      paragraphs: period.getBoundingClientRect().top - source.getBoundingClientRect().bottom,
      buttons: cancel.getBoundingClientRect().left - save.getBoundingClientRect().right,
    })
    const initial = distances()
    expect(initial.cards).toBe(20)
    expect(initial.paragraphs).toBeGreaterThan(0)
    expect(initial.buttons).toBe(9)

    gridGap.set('32px')
    await expect.poll(distances).toEqual({ ...initial, cards: 32 })
    actionGap.set('17px')
    await expect.poll(distances).toEqual({ ...initial, cards: 32, buttons: 17 })
  } finally {
    dispose()
    host.remove()
  }
})
