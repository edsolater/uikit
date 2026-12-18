/** 按 Stat 位置和内容宽度读取上次自然高度，并保存本次真实内容的最新测量。 */
import { createIndexedDBStore } from '@/capabilities/browser/indexedDB/store'

type StatHeight = { widthBucket: number; heightPx: number }
type StatHeightMemory = {
  heights: Map<number, number>
  loaded: Promise<boolean>
}

const store = createIndexedDBStore<StatHeight>('uikit-stat-heights', 'heights')
const memoryByKey = new Map<string, StatHeightMemory>()

/**
 * 每 32px 分一档，同一档内复用缓存的高度。
 * @param widthPx - 容器可用宽度，单位为像素
 * @returns 宽度所在的档位，从 0 开始
 */
export function statWidthBucket(widthPx: number): number {
  return Math.floor(widthPx / 32)
}

/**
 * 同一页面位置共用一次异步读取。
 * @param heightKey - 页面中的高度标识
 * @returns 同一位置共享的高度记录
 * @example
 * const memory = getStatHeightMemory(heightKey) // 复用该位置的读取请求
 */
export function getStatHeightMemory(heightKey: string): StatHeightMemory {
  const existing = memoryByKey.get(heightKey)
  if (existing) return existing

  const heights = new Map<number, number>()
  const loaded = store.getItemsByPrefix([heightKey]).then(
  // 按宽度区间恢复历史高度
  ([records]) => {
    for (const { widthBucket, heightPx } of records) {
      heights.set(widthBucket, heightPx)
    }
    return true
  },
  // 读取历史高度失败时提示并放弃恢复
  error => {
    console.warn('读取 Stat 历史高度失败', error)
    return false
  })
  const memory = { heights, loaded }
  memoryByKey.set(heightKey, memory)
  return memory
}

/**
 * 等历史记录加载后保存实测高度。
 * @param heightKey - 页面位置标识
 * @param memory - 该位置的高度记录
 * @param widthBucket - 宽度分组
 * @param naturalHeight - 内容自然高度
 * @returns 本次记录处理结束后完成
 * @example
 * await rememberStatHeight(heightKey, memory, widthBucket, naturalHeight) // 同宽高度变化不到 2 像素时跳过
 */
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
