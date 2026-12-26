/** 在可拖动和缩放的画布中排列节点，并沿定向连接呈现活动。 */
import { createMemo, createState, For, Show, untrack, val } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { configPlugin } from '../../plugins/tools/configPlugin'
import { dragGesture } from '../../plugins/kits/dragGesture/dragGesture'
import { kit, type KitComponentContext } from '../../tools/kit'
import { Board } from '../Board/Board'
import { Button } from '../Button/Button'
import { Flex } from '../Flex/Flex'
import { Text } from '../Text/Text'
import {
  componentName,
  type GraphCanvasEdge,
  type GraphCanvasLayout,
  type GraphCanvasNode,
  type GraphCanvasPoint,
  type GraphCanvasProps,
} from './GraphCanvas.prop'
import { arrangeNodes, drawEdge, fitBounds, type Size } from './geometry'
import './GraphCanvas.style'

const origin = { x: 0, y: 0 }
const edgeKey = (edge: GraphCanvasEdge) => JSON.stringify([edge.from, edge.to])

/** 节点负责各自的内容，画布负责世界坐标、手势和连线的生命周期。 */
export const GraphCanvas = kit(
  { name: componentName, componentDescription: '呈现可交互的有向节点图' },
  <Node extends GraphCanvasNode>(props: GraphCanvasProps<Node>, { name }: KitComponentContext) => {
    const layout = createState<GraphCanvasLayout>(untrack(() => val(props.initialLayout)) ?? {
      offset: origin,
      positions: {},
    })
    const viewport = createState<Size>({ width: 780, height: 460 })
    const sizes = createState<ReadonlyMap<string, Size>>(new Map())
    const dragging = createState(false)
    const nodes = createMemo(() => val(props.nodes))
    const autoBounds = createMemo(() => arrangeNodes(nodes().map(node => node.id), val(sizes), val(viewport).width))
    const bounds = createMemo(() => {
      const positions = val(layout).positions
      return new Map(Array.from(autoBounds(), ([id, node]) => [
        id, { ...node, ...(Object.hasOwn(positions, id) ? positions[id] : undefined) },
      ]))
    })
    const frame = createMemo(() => fitBounds(bounds().values()))
    const zoom = () => {
      const { width, height } = val(viewport)
      return val(layout).zoom ?? Math.max(0.3, Math.min(1.1, (width - 40) / frame().width, (height - 40) / frame().height))
    }
    const center = () => val(layout).center ?? frame()

    const paths = createMemo(() => {
      const current = bounds()
      const obstacles = [...current.values()]
      const paths = new Map<string, NonNullable<ReturnType<typeof drawEdge>>>()
      for (const edge of val(props.edges) ?? []) {
        const from = current.get(edge.from)
        const to = current.get(edge.to)
        const path = from && to ? drawEdge(from, to, obstacles) : undefined
        if (path) paths.set(edgeKey(edge), path)
      }
      return paths
    })
    const visiblePulses = createMemo(() => (val(props.pulses) ?? []).filter(pulse => paths().has(edgeKey(pulse))))

    function saveLayout(next = val(layout)) {
      layout.set(next)
      val(props.onLayoutChange)?.(next)
    }

    function changeZoom(factor: number, anchor = origin) {
      const previous = zoom()
      const next = Math.max(0.3, Math.min(2.5, previous * factor))
      const scale = next / previous
      const offset = val(layout).offset
      saveLayout({
        ...val(layout),
        center: center(),
        zoom: next,
        offset: {
          x: anchor.x + (offset.x - anchor.x) * scale,
          y: anchor.y + (offset.y - anchor.y) * scale,
        },
      })
    }

    /** 按下时记录世界坐标，激活后的每一帧都相对于同一原点计算。 */
    let gesture: { id?: string; start: GraphCanvasPoint; center: GraphCanvasPoint; zoom: number }
    const { plugin: dragGesture_ } = configPlugin(dragGesture, {
      canStart(event) {
        const target = event.target as Element
        const id = target.closest<HTMLElement>('[data-graph-node]')?.dataset.graphNode
        gesture = {
          id,
          start: id !== undefined ? bounds().get(id)! : val(layout).offset,
          center: center(),
          zoom: zoom(),
        }
        return true
      },
      onStart: () => dragging.set(true),
      onMove({ deltaX, deltaY }) {
        const { id, start, center, zoom } = gesture
        const nodeDrag = id !== undefined
        const scale = nodeDrag ? zoom : 1
        const point = { x: start.x + deltaX / scale, y: start.y + deltaY / scale }
        layout.set(current => ({
          ...current,
          center,
          zoom,
          ...(nodeDrag ? { positions: { ...current.positions, [id]: point } } : { offset: point }),
        }))
      },
      onEnd() {
        dragging.set(false)
        saveLayout()
      },
      onCancel() {
        dragging.set(false)
        saveLayout()
      },
    })

    /** 只用未缩放的节点尺寸计算位置。 */
    function observeNode(element: HTMLDivElement, id: string) {
      const resize = new ResizeObserver(() => {
        sizes.set(current => new Map(current).set(id, { width: element.offsetWidth, height: element.offsetHeight }))
      })
      resize.observe(element)
      return () => {
        resize.disconnect()
        sizes.set(current => {
          const next = new Map(current)
          next.delete(id)
          return next
        })
      }
    }

    function observeViewport(element: HTMLDivElement) {
      const resize = new ResizeObserver(([entry]) => viewport.set(entry.contentRect))
      const wheel = (event: WheelEvent) => {
        event.preventDefault()
        const rect = element.getBoundingClientRect()
        changeZoom(Math.exp(-event.deltaY * 0.0018), {
          x: event.clientX - rect.left - rect.width / 2,
          y: event.clientY - rect.top - rect.height / 2,
        })
      }
      resize.observe(element)
      element.addEventListener('wheel', wheel, { passive: false })
      return () => {
        resize.disconnect()
        element.removeEventListener('wheel', wheel)
      }
    }

    return (
      <Board small shadowProps={props} class={name} htmlProps={{ role: 'region', 'aria-label': props.label }}>
        <Piv
          class="GraphCanvasViewport"
          domRef={observeViewport}
          use={dragGesture_}
          htmlProps={{ 'data-dragging': val(dragging) ? '' : undefined }}
        >
          <Piv
            class="GraphCanvasWorld"
            style={{
              '--graph-transform': `translate(${val(layout).offset.x}px, ${val(layout).offset.y}px) scale(${zoom()}) translate(${-center().x}px, ${-center().y}px)`,
            }}
          >
            <svg class="GraphCanvasEdges" width="1" height="1" aria-hidden="true">
              <For each={Array.from(paths())} keyed={entry => entry[0]}>
                {entry => (
                  <g>
                    <path class="GraphCanvasEdge" d={entry()[1].path} />
                    <polygon class="GraphCanvasArrow" points={entry()[1].arrow} />
                  </g>
                )}
              </For>
              <For each={visiblePulses()} keyed={pulse => pulse.id}>
                {pulse => (
                  <path
                    class="GraphCanvasPulse"
                    d={paths().get(edgeKey(pulse()))?.path}
                    pathLength={100}
                  />
                )}
              </For>
            </svg>
            <For each={nodes()} keyed={node => node.id}>
              {node => {
                const id = untrack(() => node().id)
                return (
                  <Piv
                    class="GraphCanvasNode"
                    htmlProps={{ 'data-graph-node': id }}
                    domRef={element => observeNode(element, id)}
                    style={{
                      '--graph-x': `${bounds().get(id)?.x ?? 0}px`,
                      '--graph-y': `${bounds().get(id)?.y ?? 0}px`,
                    }}
                  >
                    {val(props.renderNode)(node)}
                  </Piv>
                )
              }}
            </For>
          </Piv>
          <Show when={!nodes().length && val(props.emptyText)}>
            <Piv class="GraphCanvasEmpty"><Text tone="hint">{props.emptyText}</Text></Piv>
          </Show>
        </Piv>
        <Flex $gap="compact" htmlProps={{ role: 'group', 'aria-label': '画布缩放' }}>
          <Button small plain htmlProps={{ type: 'button', 'aria-label': '缩小' }} onClick={() => changeZoom(1 / 1.2)}>−</Button>
          <Button small plain htmlProps={{ type: 'button', title: '适合画布', 'aria-label': '适合画布' }}
            onClick={() => saveLayout({ offset: origin, positions: val(layout).positions })}>
            {Math.round(zoom() * 100)}%
          </Button>
          <Button small plain htmlProps={{ type: 'button', 'aria-label': '放大' }} onClick={() => changeZoom(1.2)}>＋</Button>
        </Flex>
      </Board>
    )
  },
)


