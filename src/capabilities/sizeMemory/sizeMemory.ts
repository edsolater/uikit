/**
 * 按稳定作用域记忆元素尺寸的普通对象。
 *
 * 保存实测值并恢复 IndexedDB 历史，让本次测量优先于迟到的记录。
 *
 * 同一作用域在多个使用位置共享内存和持久记录。
 */
import { createIndexedDBStore } from '@/capabilities/browser/indexedDB/store'

/** 每个对象的尺寸，单位为像素。 */
type Sizes = Record<string, number>

/** 所有作用域共用的持久存储。 */
const store = createIndexedDBStore<Sizes>('uikit-element-size-memory', 'sizes')

/** 本次页面中按作用域共享的尺寸记录。 */
const memories = new Map<string, ReturnType<typeof createSizeMemory>>()

/**
 * 取得作用域的共享尺寸记录；同一 identity 在当前页面复用同一个对象。
 * @param identity - 区分不同尺寸记录的标识
 * @returns 当前页面共享的尺寸记录
 */
export function getElementSizeMemory(identity: string) {
  /** 当前作用域已经建立或新建的记录。 */
  let memory = memories.get(identity)
  if (!memory) {
    memory = createSizeMemory(identity)
    memories.set(identity, memory)
  }
  return memory
}

/**
 * 为一个稳定作用域创建记录，读取历史并按批保存本次测量。
 * @param identity - 区分持久化记录的标识
 * @returns 可读取、更新和清除的尺寸记录
 * @example
 * const memory = createSizeMemory('orders')
 * memory.restore(await memory.loaded) // 恢复历史尺寸，保留本次已测的值
 */
function createSizeMemory(identity: string) {
  /** 当前生效的尺寸值。 */
  const sizes: Sizes = {}

  /** 本次已测量或清除的项，稍后读到历史记录也不覆盖。 */
  const measured = new Set<string>()

  /** 合并持久写入的计时器。 */
  let scheduled: ReturnType<typeof setTimeout> | undefined

  /** 当前作用域的异步历史读取结果。 */
  const loaded = store.getItemsByPrefix([identity]).then(([records]) => records[0])

  /**
   * 将近期更新合并写入，等历史读取结束后保存当前值。
   */
  const scheduleSave = () => {
    clearTimeout(scheduled)
    scheduled = setTimeout(() => {
      void loaded.then(() => store.setItem([identity, 0], sizes))
    }, 100)
  }

  return {
    sizes,
    loaded,
    /**
     * 恢复历史尺寸，跳过这次已测量或已清除的项。
     * @param history - 上次保存的尺寸，没有记录时跳过
     */
    restore(history: Sizes | undefined) {
      if (history) for (const [key, value] of Object.entries(history)) {
        if (!measured.has(key)) sizes[key] = value
      }
    },
    /**
     * 记录实测尺寸，尺寸变了才安排保存。
     * @param key - 被测对象标识
     * @param value - 本次测量值
     * @returns 尺寸变化时为 true
     */
    remember(key: string, value: number) {
      measured.add(key)
      if (sizes[key] === value) return false
      sizes[key] = value
      scheduleSave()
      return true
    },
    /**
     * 清除这项尺寸，之后读到历史记录也不恢复。
     * @param key - 要忘记的尺寸标识
     * @returns 删除已有记录时为 true
     */
    forget(key: string) {
      measured.add(key)
      if (!(key in sizes)) return false
      delete sizes[key]
      scheduleSave()
      return true
    },
  }
}
