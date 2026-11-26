/**
 * Table 的完整尺寸坐标轴。
 *
 * 累加 StableCell 交付的尺寸，并按像素查询项目。
 *
 * 估计和记忆留在 StableCell，窗口与锚点共用同一坐标。
 */

/**
 * 将已解析尺寸转换为完整累计坐标，末项为完整长度。
 */
export function createTableAxis(sizes: number[]) {
  /** 项目起点和完整末端。 */
  const offsets = [0]
  for (const size of sizes) offsets.push(offsets[offsets.length - 1] + size)
  return {
    offsets,
    /**
     * 返回像素位置所在项目；末端归最后一项。
     */
    findIndexAt(position: number) {
      /** 二分左边界。 */
      let low = 0
      /** 二分右边界。 */
      let high = sizes.length
      while (low < high) {
        /** 本次检查项。 */
        const middle = Math.floor((low + high) / 2)
        if (offsets[middle + 1] <= position) low = middle + 1
        else high = middle
      }
      return Math.min(low, Math.max(0, sizes.length - 1))
    },
  }
}
