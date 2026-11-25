/**
 * Table 虚拟轴的累计位置。
 *
 * 将已测尺寸及同类估计转换为像素坐标，并按位置查找项目。
 *
 * 让窗口和锚点使用完整数据的同一条坐标轴。
 */

/**
 * 根据项目身份和已测尺寸构造累计坐标；未知项目使用同类均值。
 * 首项可独立估计，其余项目使用 defaultSize 或普通项均值；offsets 包含末端位置。
 */
export function createTableAxis(keys: string[], measurements: Record<string, number>, defaultSize: number, separateFirstItem = false, firstItemSize = defaultSize) {
  /** 参与均值的已测普通项目。 */
  const known = keys.slice(separateFirstItem ? 1 : 0).map(key => measurements[key]).filter((value): value is number => value !== undefined)

  /** 未测普通项目使用的像素估计。 */
  const mean = known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : defaultSize

  /** 每个项目起点及完整轴末端的像素位置。 */
  const offsets = [0]
  for (const [index, key] of keys.entries())
    offsets.push(offsets[offsets.length - 1] + (measurements[key] ?? (separateFirstItem && index === 0 ? firstItemSize : mean)))

  return {
    offsets,
    /**
     * 返回像素位置所在的项目索引，末端以最后一个项目为界。
     */
    findIndexAt(position: number) {
      /** 二分查找的左侧边界。 */
      let low = 0

      /** 二分查找的右侧边界。 */
      let high = keys.length
      while (low < high) {
        /** 当前检查的项目索引。 */
        const middle = Math.floor((low + high) / 2)
        if (offsets[middle + 1] <= position) low = middle + 1
        else high = middle
      }
      return Math.min(low, Math.max(0, keys.length - 1))
    },
  }
}

/**
 * 按轴身份聚合符合条件的已测贡献，返回每个项目的最大自然尺寸。
 */
export function aggregateTableSizes(contributions: Record<string, number>, include: (identity: string[]) => boolean = () => true) {
  /** 轴身份对应的最大尺寸。 */
  const sizes: Record<string, number> = {}
  for (const [identity, size] of Object.entries(contributions)) {
    /** 已序列化贡献中的身份字段。 */
    const parts = JSON.parse(identity) as string[]
    if (!include(parts)) continue
    const [axis] = parts
    sizes[axis] = Math.max(sizes[axis] ?? 0, size)
  }
  return sizes
}
