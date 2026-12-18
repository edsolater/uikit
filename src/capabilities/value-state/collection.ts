import type { Collection } from '@edsolater/fnkit'

/**
 * 预留集合状态入口。尚未实现，调用就会抛错。
 *
 * @param initial - 初始集合
 */
export function createCollection<InitialCollection extends Collection>(
  initial: InitialCollection,
) {
  throw new Error('to impliment')
}
