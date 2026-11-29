/**
 * 按稳定作用域记忆元素尺寸的普通对象。
 *
 * 保存实测值并恢复 IndexedDB 历史，让本次测量优先于迟到的记录。
 *
 * 同一作用域在多个使用位置共享内存和持久记录。
 */
import { createIndexedDBStore } from '@/capabilities/browser/indexedDB/store'

/** 稳定尺寸身份到像素值的映射。 */
type Sizes = Record<string, number>

/** 所有作用域共用的持久存储。 */
const store = createIndexedDBStore<Sizes>('uikit-element-size-memory', 'sizes')

/** 本次页面中按作用域共享的尺寸记录。 */
const memories = new Map<string, ReturnType<typeof createSizeMemory>>()

/**
 * 取得作用域的共享尺寸记录；同一 identity 在当前页面复用同一个对象。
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
 */
function createSizeMemory(identity: string) {
  /** 当前生效的尺寸值。 */
  const sizes: Sizes = {}

  /** 本次已经测量或遗忘的身份，不由迟到历史覆盖。 */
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
     * 合入历史值，保留本次已测量或遗忘的身份。
     */
    restore(history: Sizes | undefined) {
      if (history) for (const [key, value] of Object.entries(history)) {
        if (!measured.has(key)) sizes[key] = value
      }
    },
    /**
     * 记住身份的实测值；值变化时安排持久写入并返回 true。
     */
    remember(key: string, value: number) {
      measured.add(key)
      if (sizes[key] === value) return false
      sizes[key] = value
      scheduleSave()
      return true
    },
    /**
     * 移除身份的当前值并阻止历史恢复；确有删除时返回 true。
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
