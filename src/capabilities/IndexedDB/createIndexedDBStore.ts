/** 按需打开浏览器中的 IndexedDB 键值表，批量读和单项写分别使用独立事务。 */
export function createIndexedDBStore<Value>(databaseName: string, storeName: string) {
  let connection: Promise<IDBDatabase> | undefined

  function open() {
    return connection ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(storeName)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }

  return {
    /** 按复合键首段批量读取，各组按传入顺序返回。 */
    async getItemsByPrefix(prefixes: readonly string[]): Promise<Value[][]> {
      const database = await open()
      const store = database.transaction(storeName).objectStore(storeName)
      return Promise.all(prefixes.map(prefix => new Promise<Value[]>((resolve, reject) => {
        const range = IDBKeyRange.bound([prefix], [prefix, Infinity])
        const request = store.getAll(range)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })))
    },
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
