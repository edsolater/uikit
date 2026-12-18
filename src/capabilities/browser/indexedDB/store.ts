/**
 * 按需打开浏览器中的 IndexedDB 键值表，批量读和单项写分别使用独立事务。
 * @param databaseName - 数据库名称
 * @param storeName - 保存记录的对象仓库名
 * @returns 按前缀读取和按键写入的方法
 * @example
 * const store = createIndexedDBStore('ui', 'sizes') // 用于保存尺寸记录
 */
export function createIndexedDBStore<Value>(databaseName: string, storeName: string) {
  let connection: Promise<IDBDatabase> | undefined

  /**
   * 打开数据库，后续读写复用同一连接。
   * @returns 数据库连接就绪后完成
   */
  function open() {
    return connection ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(storeName)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }

  return {
    /**
     * 按复合键首段批量读取，各组按传入顺序返回。
     * @param prefixes - 要匹配的复合键首段
     * @returns 每个前缀对应一组值，顺序与输入一致
     * @example
     * await store.getItemsByPrefix(['width', 'height']) // 依次取得宽度组和高度组
     */
    async getItemsByPrefix(prefixes: readonly string[]): Promise<Value[][]> {
      const database = await open()
      const store = database.transaction(storeName).objectStore(storeName)
      return Promise.all(prefixes.map(
      // 按前缀读取对应的记录
      prefix => new Promise<Value[]>((resolve, reject) => {
        const range = IDBKeyRange.bound([prefix], [prefix, Infinity])
        const request = store.getAll(range)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })))
    },
    /**
     * 写入记录，同键覆盖。
     * @param key - 记录标识或复合键
     * @param value - 要保存的内容
     * @returns 写入事务完成后结束
     */
    async setItem(key: string | [string, number], value: Value): Promise<void> {
      const database = await open()
      return new Promise((resolve, reject) => {
        const transaction = database.transaction(storeName, 'readwrite')
        transaction.oncomplete = () => resolve()
        transaction.onabort = () => reject(transaction.error)
        transaction.objectStore(storeName).put(value, key)
      })
    },
  }
}
