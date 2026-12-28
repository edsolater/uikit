/** 图画布的节点、关系和可保存的视图位置。 */
import type { Accessor, JSX } from '@/foundation'
import type { KitController, KitProps } from '../../tools/kit'

export const componentName = 'GraphCanvas'

/** 节点的稳定身份，调用方可附带自己的内容。 */
export type GraphCanvasNode = { id: string }

/** 从起点指向终点的关系。 */
export type GraphCanvasEdge = { from: string; to: string }

/** 沿现有边播放一次的脉冲。ID 区分同一对节点的多次活动。 */
export type GraphCanvasPulse = GraphCanvasEdge & { id: string }

/** 本地坐标，单位为 CSS 像素。 */
export type GraphCanvasPoint = { x: number; y: number }

/** 视图快照。没有自定中心和缩放时，根据当前画布自动适配。 */
export type GraphCanvasLayout = {
  offset: GraphCanvasPoint
  positions: Readonly<Record<string, GraphCanvasPoint>>
  zoom?: number
  center?: GraphCanvasPoint
}

/** 节点内容与视图存取由使用方提供，位置和手势由画布处理。 */
export type GraphCanvasProps<Node extends GraphCanvasNode = GraphCanvasNode> = KitProps<{
  controller: GraphCanvasController<Node>
  props: {
    label: string
    nodes: readonly Node[]
    edges?: readonly GraphCanvasEdge[]
    pulses?: readonly GraphCanvasPulse[]
    emptyText?: string
    /** 只在实例建立时读取。 */
    initialLayout?: GraphCanvasLayout
    /** 节点内容可随同一 ID 的数据变化而更新。 */
    renderNode: (node: Accessor<Node>) => JSX.Element
    /** 拖动结束、缩放或适配画布后交付位置。 */
    onLayoutChange?: (layout: GraphCanvasLayout) => void
  }
}>

export interface GraphCanvasController<Node extends GraphCanvasNode = GraphCanvasNode>
  extends KitController<{ props: GraphCanvasProps<Node> }> {}
