/** 由节点尺寸和位置推导自动排布、适配范围与有向边。 */
import type { GraphCanvasPoint } from './GraphCanvas.prop'

export type Size = { width: number; height: number }
export type NodeBounds = GraphCanvasPoint & Size

/** 根据画布宽度排成网格，每行留出该行最高节点所需的空间。 */
export function arrangeNodes(ids: readonly string[], sizes: ReadonlyMap<string, Size>, viewportWidth: number) {
  const minGap = 44
  const width = Math.max(0, ...Array.from(sizes.values(), size => size.width)) || 208
  const availableColumns = Math.max(2, Math.floor(viewportWidth / (width + minGap)))
  const columns = Math.max(1, Math.min(availableColumns, Math.ceil(Math.sqrt(ids.length))))
  const horizontalGap = Math.max(minGap, Math.min(230, (viewportWidth / columns - width) * 0.64))
  const verticalGap = Math.max(minGap, Math.min(104, (viewportWidth - 540) * 0.2 + minGap))
  const bounds = new Map<string, NodeBounds>()
  let top = 0
  for (let start = 0; start < ids.length; start += columns) {
    const row = ids.slice(start, start + columns)
    const rowHeight = Math.max(...row.map(id => sizes.get(id)?.height ?? 80))
    row.forEach((id, index) => {
      bounds.set(id, {
        ...(sizes.get(id) ?? { width, height: 80 }),
        x: (index - (row.length - 1) / 2) * (width + horizontalGap),
        y: top + rowHeight / 2,
      })
    })
    top += rowHeight + verticalGap
  }
  return bounds
}

/** 返回恰好包围节点的中心与大小，用于自动适配画布。 */
export function fitBounds(nodes: Iterable<NodeBounds>): NodeBounds {
  const all = [...nodes]
  if (!all.length) return { x: 0, y: 0, width: 1, height: 1 }
  const left = Math.min(...all.map(node => node.x - node.width / 2))
  const right = Math.max(...all.map(node => node.x + node.width / 2))
  const top = Math.min(...all.map(node => node.y - node.height / 2))
  const bottom = Math.max(...all.map(node => node.y + node.height / 2))
  return { x: (left + right) / 2, y: (top + bottom) / 2, width: right - left, height: bottom - top }
}

/** 从源节点边缘画到目标节点边缘，反向边绕经各自右侧。 */
export function drawEdge(from: NodeBounds, to: NodeBounds, obstacles: readonly NodeBounds[]) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy)
  if (!length) return

  const startInset = Math.min(0.48, (from.width / 2 + 8) / Math.abs(dx), (from.height / 2 + 8) / Math.abs(dy))
  const endInset = Math.min(0.48, (to.width / 2 + 8) / Math.abs(dx), (to.height / 2 + 8) / Math.abs(dy))
  const normal = { x: -dy / length, y: dx / length }
  const start = { x: from.x + dx * startInset, y: from.y + dy * startInset }
  const end = { x: to.x - dx * endInset, y: to.y - dy * endInset }
  const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
  const span = Math.hypot(end.x - start.x, end.y - start.y)
  const bend = Math.min(36, span * 0.23)
  const obstacleClearance = 12
  const blocked: { low: number; high: number }[] = []
  for (const obstacle of obstacles) {
    if (obstacle === from || obstacle === to) continue
    // 曲线与端点方向平行的投影随 t 线性前进，法向偏移为 2t(1−t) 倍控制点偏移。
    const x = obstacle.x - start.x
    const y = obstacle.y - start.y
    const along = x * normal.y - y * normal.x
    const alongRadius = (Math.abs(normal.y) * obstacle.width + Math.abs(normal.x) * obstacle.height) / 2 + obstacleClearance
    const enter = (along - alongRadius) / span
    const leave = (along + alongRadius) / span
    if (enter <= 0 || leave >= 1) continue

    const across = x * normal.x + y * normal.y
    const acrossRadius = (Math.abs(normal.x) * obstacle.width + Math.abs(normal.y) * obstacle.height) / 2 + obstacleClearance
    if (across + acrossRadius <= 0) continue
    const enterOffset = 2 * enter * (1 - enter)
    const leaveOffset = 2 * leave * (1 - leave)
    const minOffset = Math.min(enterOffset, leaveOffset)
    const maxOffset = enter < 0.5 && leave > 0.5 ? 0.5 : Math.max(enterOffset, leaveOffset)
    blocked.push({ low: (across - acrossRadius) / maxOffset, high: (across + acrossRadius) / minOffset })
  }
  let routeBend = bend
  for (const obstacle of blocked.sort((left, right) => left.low - right.low)) {
    if (obstacle.low > routeBend) break
    routeBend = Math.max(routeBend, obstacle.high)
  }
  const control = { x: mid.x + normal.x * routeBend, y: mid.y + normal.y * routeBend }

  const angle = Math.atan2(end.y - control.y, end.x - control.x)
  const base = { x: end.x - Math.cos(angle) * 9, y: end.y - Math.sin(angle) * 9 }
  const wing = { x: -Math.sin(angle) * 4, y: Math.cos(angle) * 4 }
  return {
    path: `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`,
    arrow: `${end.x},${end.y} ${base.x + wing.x},${base.y + wing.y} ${base.x - wing.x},${base.y - wing.y}`,
  }
}



