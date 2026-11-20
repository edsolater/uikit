/** 按 Stat 位置和内容宽度读取上次自然高度，并保存本次真实内容的最新测量。 */
import { createIndexedDBStore } from '@/capabilities/IndexedDB/createIndexedDBStore'

type StatHeight = { widthBucket: number; heightPx: number }
type StatHeightMemory = {
  heights: Map<number, number>
  loaded: Promise<boolean>
}

const store = createIndexedDBStore<StatHeight>('uikit-stat-heights', 'heights')
const memoryByKey = new Map<string, StatHeightMemory>()

/** 按实际可用宽度分档，让轻微的容器尺寸变化复用同一个位置高度。 */
export function statWidthBucket(widthPx: number): number {
  return Math.floor(widthPx / 32)
}

/** 同一页面位置共用一次异步读取。 */
export function getStatHeightMemory(heightKey: string): StatHeightMemory {
  const existing = memoryByKey.get(heightKey)
  if (existing) return existing

  const heights = new Map<number, number>()
  const loaded = store.getItemsByPrefix([heightKey]).then(([records]) => {
    for (const { widthBucket, heightPx } of records) {
      heights.set(widthBucket, heightPx)
    }
    return true
  }, error => {
    console.warn('读取 Stat 历史高度失败', error)
    return false
  })
  const memory = { heights, loaded }
  memoryByKey.set(heightKey, memory)
  return memory
}

export async function rememberStatHeight(
  heightKey: string,
  memory: StatHeightMemory,
  widthBucket: number,
  naturalHeight: number,
): Promise<void> {
  if (!await memory.loaded) return
  const heightPx = Math.ceil(naturalHeight)
  const previous = memory.heights.get(widthBucket)
  if (previous !== undefined && Math.abs(heightPx - previous) < 2) return

  memory.heights.set(widthBucket, heightPx)
  try {
    await store.setItem([heightKey, widthBucket], { widthBucket, heightPx })
  } catch (error) {
    console.warn('保存 Stat 历史高度失败', error)
  }
}
