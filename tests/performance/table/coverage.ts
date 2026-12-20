/**
 * 表格可见轨道的命中采样。
 *
 * 从每个至少露出一个像素的轨道中选取一个整数坐标。
 *
 * 仅剩一像素时，半像素中点可能被浏览器舍入到相邻格。
 */

/**
 * 取可见交集内靠近中点的整数坐标，只采样露出至少一个 CSS 像素的轨道。
 * @param start - 轨道起点
 * @param end - 轨道终点
 * @param min - 可见区域起点
 * @param max - 可见区域终点
 * @returns 命中坐标，没有足够的可见面积时返回 undefined
 * @example
 * visibleTrackCenter(10.2, 11.2, 0, 20) // 11
 */
export function visibleTrackCenter(start: number, end: number, min: number, max: number) {
  const left = Math.max(min, start)
  const right = Math.min(max, end)
  if (right - left >= 1) return Math.max(Math.ceil(left), Math.floor((left + right) / 2))
}

/**
 * 在可见区间内选取靠近中点的整数坐标，排除单独处理的固定首项。
 * @param tracks - 浏览器解析出的行高或列宽
 * @param origin - 第一条轨道在视口中的起点
 * @param min - 可见区域起点
 * @param max - 可见区域终点，不含此坐标
 * @returns 可见轨道的绝对下标和命中点
 * @example
 * trackCenters('96px 96px', -81, 110, 800) // 第二列只露出 1px，采样点为 110
 */
export function trackCenters(tracks: string, origin: number, min: number, max: number) {
  const visible: { index: number; center: number }[] = []
  for (const [index, size] of tracks.split(' ').entries()) {
    const end = origin + Number.parseFloat(size)
    if (index > 0) {
      const center = visibleTrackCenter(origin, end, min, max)
      if (center !== undefined) visible.push({ index, center })
    }
    origin = end
    if (origin >= max) break
  }
  return visible
}
