/** 在浏览器中验证关系方向、活动动画和可保存的图布局。 */
import { afterEach, expect, test } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createState, render } from '@/foundation'
import { Button } from '../Button/Button'
import { UIKitRoot } from '../UIKitRoot/UIKitRoot'
import { GraphCanvas } from './GraphCanvas'
import type { GraphCanvasLayout, GraphCanvasPulse } from './GraphCanvas.prop'

let host: HTMLElement
let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  host?.remove()
})

test('双向关系分别绘制，新增脉冲沿对应关系播放，缩放交付布局快照', async () => {
  host = document.body.appendChild(document.createElement('div'))
  const pulses = createState<readonly GraphCanvasPulse[]>([])
  let saved: GraphCanvasLayout | undefined
  let opened = 0
  dispose = render(() => (
    <UIKitRoot>
      <GraphCanvas
        label="通信图"
        nodes={[{ id: 'a', title: '节点甲' }, { id: 'b', title: '节点乙' }]}
        edges={[{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }, { from: 'a', to: 'b' }]}
        pulses={pulses}
        renderNode={node => <Button onClick={() => { opened++ }}>{node().title}</Button>}
        onLayoutChange={layout => { saved = layout }}
      />
    </UIKitRoot>
  ), host)

  const [forward, reverse] = Array.from(host.querySelectorAll('.GraphCanvasEdge'))
  expect(host.querySelectorAll('.GraphCanvasArrow')).toHaveLength(2)
  expect(forward?.getAttribute('d')).not.toBe(reverse?.getAttribute('d'))
  expect(host.querySelector('.GraphCanvasPulse')).toBeNull()
  await expect.poll(() => {
    const nodes = Array.from(host.querySelectorAll('[data-graph-node]'), node => node.getBoundingClientRect())
    return nodes.length === 2 && nodes[0]!.width > 0 && nodes[0]!.right < nodes[1]!.left
  }).toBe(true)
  pulses.set([{ id: 'event', from: 'a', to: 'b' }])
  const prefersReducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  await expect.poll(() => host.querySelector('.GraphCanvasPulse')?.getAnimations().length).toBe(prefersReducedMotion ? 0 : 1)
  expect(host.querySelector('.GraphCanvasPulse')?.getAttribute('d')).toBe(forward?.getAttribute('d'))

  await page.getByRole('button', { name: '放大' }).click()
  expect(saved?.zoom).toBeGreaterThan(1)
  await page.getByRole('button', { name: '适合画布' }).click()
  expect(saved?.zoom).toBeUndefined()
  expect(saved?.offset).toEqual({ x: 0, y: 0 })
  const button = page.getByRole('button', { name: '节点甲' })
  await button.click()
  await userEvent.dragAndDrop(button, button, {
    sourcePosition: { x: 12, y: 12 },
    targetPosition: { x: 43, y: 12 },
  })
  expect(opened).toBe(1)
  expect(saved?.positions.a?.x).toBeDefined()
})

test('窄画布仍按两列排列，连接层位于节点内容之后', async () => {
  host = document.body.appendChild(document.createElement('div'))
  host.style.width = '340px'
  dispose = render(() => (
    <UIKitRoot>
      <GraphCanvas
        label="窄屏关系图"
        nodes={['甲', '乙', '丙', '丁'].map(id => ({ id }))}
        renderNode={node => <Button>{node().id}</Button>}
        edges={[{ from: '甲', to: '丁' }, { from: '丁', to: '甲' }]}
      />
    </UIKitRoot>
  ), host)
  const rects = () => Array.from(host.querySelectorAll('[data-graph-node]'), node => node.getBoundingClientRect())
  await expect.poll(() => {
    const [first, second, third, fourth] = rects()
    return first!.right < second!.left && third!.right < fourth!.left && first!.bottom < third!.top
  }).toBe(true)
  const edge = host.querySelector('.GraphCanvasEdges')!
  const card = host.querySelector('[data-graph-node]')!
  expect(edge.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(getComputedStyle(card).backgroundColor).toBe(getComputedStyle(host.querySelector('.GraphCanvasViewport')!).backgroundColor)
})

test('宽画布分两行，保存为一行的节点仍由独立方向绕开中间卡片', async () => {
  host = document.body.appendChild(document.createElement('div'))
  host.style.width = '1200px'
  const nodes = ['a', 'b', 'c', 'd'].map(id => ({ id }))
  const edges = [{ from: 'a', to: 'd' }, { from: 'd', to: 'a' }]
  function renderGraph(initialLayout?: GraphCanvasLayout) {
    return render(() => (
      <UIKitRoot>
        <GraphCanvas label="宽关系图" nodes={nodes} edges={edges} initialLayout={initialLayout}
          renderNode={node => <Button>{node().id}</Button>} />
      </UIKitRoot>
    ), host)
  }
  const rects = () => Array.from(host.querySelectorAll('[data-graph-node]'), node => node.getBoundingClientRect())
  dispose = renderGraph()
  await expect.poll(() => {
    const [first, second, third] = rects()
    return second!.left - first!.right >= 170 && third!.top - first!.bottom >= 80
  }).toBe(true)

  dispose()
  dispose = renderGraph({ offset: { x: 0, y: 0 }, positions: { a: { x: -390, y: 0 }, b: { x: -130, y: 0 }, c: { x: 130, y: 0 }, d: { x: 390, y: 0 } } })
  await expect.poll(() => {
    const [, firstObstacle, secondObstacle] = rects()
    const paths = [...host.querySelectorAll<SVGPathElement>('.GraphCanvasEdge')]
    return paths.length === 2 && paths.every(path => {
      const transform = path.getScreenCTM()!
      const length = path.getTotalLength()
      return Array.from({ length: 25 }, (_, index) => path.getPointAtLength(length * index / 24).matrixTransform(transform))
        .every(point => [firstObstacle!, secondObstacle!].every(obstacle => (
          point.x < obstacle.left || point.x > obstacle.right || point.y < obstacle.top || point.y > obstacle.bottom
        )))
    })
  }).toBe(true)
})

