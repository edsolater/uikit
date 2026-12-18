/** Map 与 WeakMap 的类型增强：允许 undefined 查询。

项目约定不存储 undefined 键；它表示缺失，查询结果也为 undefined。

这是使用约定，不增加运行时检查。未知输入的识别由业务登记表负责，不放宽全局查询。
*/
export {}

declare global {
  interface WeakMap<K extends WeakKey, V> {
    /**
     * 查询未提供键的情况。
     * @param key - 缺省键
     * @returns 固定为 undefined
     */
    get(key: undefined): undefined
    /**
     * 按可能缺省的键查找。
     * @param key - 要查找的键，可为 undefined
     * @returns 命中的值，未命中时为 undefined
     */
    get(key: K | undefined): V | undefined
  }

  interface Map<K, V> {
    /**
     * 查询未提供键的情况。
     * @param key - 缺省键
     * @returns 固定为 undefined
     */
    get(key: undefined): undefined
    /**
     * 按可能缺省的键查找。
     * @param key - 要查找的键，可为 undefined
     * @returns 命中的值，未命中时为 undefined
     */
    get(key: K | undefined): V | undefined
  }
}
