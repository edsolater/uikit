import { expect, test } from 'vitest'
import { render } from '@/foundation'
import { cssRoot } from '@/style-system'
import { Content } from '../Content/Content'
import { Flex } from '../Flex/Flex'
import { Grid } from '../Grid/Grid'
import { Group } from './Group'
import '@/css/uikit-root.css'

test('信息组独立留白，也能交给外层内容流或排列容器管理', () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const host = document.body.appendChild(document.createElement('main'))
  const dispose = render(
    () => (
      <>
        <div id="standalone" style={{ display: 'flow-root' }}>
          <Group>单个模型</Group>
        </div>
        <Content as="ul" id="models">
          <Group as="li">模型一</Group>
          <Group as="li">模型二</Group>
        </Content>
        <Flex id="inline" $row $gap="7px">
          <Group>模型一</Group>
          <Group>模型二</Group>
        </Flex>
        <Grid id="stack" $gap="11px">
          <Group>模型一</Group>
          <Group>模型二</Group>
        </Grid>
      </>
    ),
    host,
  )

  try {
    const standalone = host.querySelector('#standalone')!
    const edges = standalone.getBoundingClientRect()
    const group = standalone.firstElementChild!
    const rect = group.getBoundingClientRect()
    const margin = rect.left - edges.left
    expect(group.matches('div.Group')).toBe(true)
    expect(margin).toBeGreaterThan(0)
    expect(edges.right - rect.right).toBeCloseTo(margin, 1)
    expect(rect.top - edges.top).toBeCloseTo(margin, 1)
    expect(edges.bottom - rect.bottom).toBeCloseTo(margin, 1)

    const models = host.querySelector('ul#models')!
    const listRect = models.getBoundingClientRect()
    const first = models.firstElementChild!.getBoundingClientRect()
    const last = models.lastElementChild!.getBoundingClientRect()
    expect(models.querySelectorAll(':scope > li.Group')).toHaveLength(2)
    expect(first.left).toBeCloseTo(listRect.left, 1)
    expect(last.right).toBeCloseTo(listRect.right, 1)
    expect(first.top).toBeCloseTo(listRect.top, 1)
    expect(last.bottom).toBeCloseTo(listRect.bottom, 1)
    expect(last.top - first.bottom).toBeCloseTo(margin, 1)

    const flex = host.querySelector('#inline')!
    const grid = host.querySelector('#stack')!
    const flexItems = Array.from(flex.children, item => item.getBoundingClientRect())
    const gridItems = Array.from(grid.children, item => item.getBoundingClientRect())
    expect(flexItems[0]!.left).toBeCloseTo(flex.getBoundingClientRect().left, 1)
    expect(flexItems[1]!.left - flexItems[0]!.right).toBeCloseTo(7, 1)
    expect(gridItems[0]!.top).toBeCloseTo(grid.getBoundingClientRect().top, 1)
    expect(gridItems[1]!.top - gridItems[0]!.bottom).toBeCloseTo(11, 1)
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})
