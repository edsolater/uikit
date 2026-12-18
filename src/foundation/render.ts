/**
 * Solid 渲染、根作用域与 props 接入。
 *
 * 保留底层的子树复用、DOM 提交时机和 props 惰性读取；上层不直接引用 Solid。
 *
 * 统一公开渲染、根作用域与 props 能力；内部计算和 owner 接入另归 reactivity。
 */
import { createMemo, omit as nativeOmit, type Merge } from 'solid-js'
import { getKeys, isFunction } from '@edsolater/fnkit'

/** 使用 Solid 的惰性过滤视图，支持 Props 对象及其 getter。 */
export const omitProps = nativeOmit as typeof nativeOmit & {
  /**
   * 排除指定属性。
   * @param props - 读取原属性对象
   * @param keys - 要排除的字段名
   * @returns 不含这些字段的属性视图
   */
  <Props extends object, Key extends keyof Props>(
    props: () => Props,
    ...keys: Key[]
  ): Omit<Props, Key>
}

/**
 * 合并属性。同名时后传的优先，遇到 undefined 就往前找。
 * @param sources - 从低到高排列的属性来源
 * @returns 按优先级读取各层的属性视图
 * @example
 * mergeProps({ size: 1 }, { size: undefined }).size // 1
 */
export function mergeProps<T extends unknown[]>(...sources: T): Merge<T> {
  const readSources = sources.map(source =>
    isFunction(source) ? createMemo(() => source() || {}) : () => source || {},
  )
  const hasProperty = (key: PropertyKey) =>
    readSources.some(read => key in read())
  /**
   * 从高到低查找首个非 undefined 的值。
   * @param key - 要查找的属性名
   * @returns 最终生效的属性值
   */
  const readProperty = (key: PropertyKey) => {
    for (let index = readSources.length - 1; index >= 0; index--) {
      const value = readSources[index]()[key]
      if (value !== undefined) return value
    }
  }

  return new Proxy(
    {},
    {
      get: (_, key) => readProperty(key),
      has: (_, key) => hasProperty(key),
      ownKeys: () => getKeys(readSources, { read: read => read() }),
      // 为合并后仍存在的属性提供描述
      getOwnPropertyDescriptor: (_, key) =>
        hasProperty(key)
          ? {
              enumerable: true,
              configurable: true,
              get: () => readProperty(key),
            }
          : undefined,
    },
  ) as Merge<T>
}
