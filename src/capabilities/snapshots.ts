/**
 * State 快照工具。
 *
 * 递归读取普通对象、数组和元组里的 State。
 *
 * 需要保留这一刻的值时，取一次快照即可。
 */
import { isObjectLiteral } from '@edsolater/fnkit'
import { isState, type State } from '@/foundation'

type SnapshotLeaf =
  | string
  | number
  | boolean
  | bigint
  | symbol
  | null
  | undefined
  | Date
  | RegExp
  | Error
  | Map<any, any>
  | Set<any>
  | WeakMap<any, any>
  | WeakSet<any>
  | Promise<any>

/**
 * 深度解包树形值来源后的快照类型。
 */
export type Snapshot<T> =
  T extends State<infer Value>
    ? Snapshot<Value>
    : T extends SnapshotLeaf
      ? T
      : T extends (...args: any[]) => any
        ? T
        : T extends [...infer Items]
          ? { [Index in keyof Items]: Snapshot<Items[Index]> }
          : T extends (infer Item)[]
            ? Snapshot<Item>[]
            : T extends object
              ? { [Key in keyof T]: Snapshot<T[Key]> }
              : T

/**
 * 读取树形输入的当前快照。
 * @param tree - 含响应式来源的树
 * @returns 各个来源当前值组成的快照
 */
export function snapshot<T>(tree: T): Snapshot<T>
export function snapshot<T>(tree: T | undefined): Snapshot<T> | undefined
export function snapshot<T>(tree: T | undefined): Snapshot<T> | undefined {
  return readSnapshot(tree)
}

/**
 * 读取当前快照。
 * @param input - 要展开的来源或嵌套结构
 * @returns 展开后的当前值
 */
function readSnapshot<T>(input: T): Snapshot<T>
function readSnapshot<T>(input: T | undefined): Snapshot<T> | undefined
// 递归读取数组和普通对象里的 State
function readSnapshot<T>(input: T | undefined): Snapshot<T> | undefined {
  if (isState(input)) {
    return readSnapshot(input._read()) as Snapshot<T>
  }

  if (Array.isArray(input)) {
    return input.map(item => readSnapshot(item)) as Snapshot<T>
  }

  if (isObjectLiteral(input)) {
    const snapshot: Record<string, unknown> = {}
    for (const key of Object.keys(input)) {
      snapshot[key] = readSnapshot((input as Record<string, unknown>)[key])
    }
    return snapshot as Snapshot<T>
  }

  return input as Snapshot<T> | undefined
}
