/**
 * 行列身份与绝对坐标。
 *
 * 从当前输入生成稳定的行列键，并保留已发布顺序和索引。
 *
 * 虚拟表格分批交付数据时，已显示的格子仍可定位，交互也能查询最新位置。
 */
import { createMemo, createState, source, state, val } from '@/foundation'
import type { TableColumnKey, TableProps } from './Table.prop'
import type { Publication } from './work-scheduler'

/**
 * 显式键优先。相同的身份值按出现次序复用节点，只保留本次仍在表中的身份。
 * @param props - 行数和行身份来源
 * @returns 随记录变化的行标识列表
 * @example
 * createRowKeys(props) // 重排后按身份复用行
 */
function createRowKeys(props: Pick<TableProps, 'rowCount' | 'rowKey' | 'rowIdentity'>) {
  let nextId = 0
  let previous = new Map<unknown, string[]>()
  return createState(
  // 为当前行生成可复用的标识
  () => {
    const count = val(props.rowCount)
    const key = val(props.rowKey)
    const identity = val(props.rowIdentity)
    if (key || !identity) return Array.from({ length: count }, (_, index) => key ? key(index) : String(index))
    const active = new Map<unknown, string[]>()
    const rows = Array.from({ length: count },
    // 用出现次序区分身份相同的行
    (_, index) => {
      const value = identity(index)
      const ids = active.get(value) ?? []
      const id = previous.get(value)?.[ids.length] ?? String(++nextId)
      ids.push(id)
      active.set(value, ids)
      return id
    })
    previous = active
    return rows
  }, {
    equals: (before, next) => before.length === next.length && before.every((key, index) => key === next[index]),
  })
}

/**
 * 交互读取最新坐标，渲染使用同一次发布的行列，避免重排过程中出现行列错配。
 * @param props - 记录和列配置
 * @param rootView - 同步发布行列顺序的读取入口
 * @returns 行列标识和位置查询入口
 * @example
 * createCoordinates(props, rootView) // 重排后可按键查询新位置
 */
export function createCoordinates(
  props: Pick<TableProps, 'rowCount' | 'columnCount' | 'rowKey' | 'rowIdentity' | 'columnKey' | 'virtual'>,
  rootView: Publication,
) {
  /** 位置用于默认身份，行列重排时按调用方提供的稳定键复用节点。 */
  const currentColumns = state(
  // 没有指定列键时按位置识别
  () => Array.from(
    { length: val(props.columnCount) }, (_, index) => val(props.columnKey)?.(index) ?? index,
  ))
  const requestedColumns = state(rootView(() => val(currentColumns)))
  const currentRows = createRowKeys(props)
  const requestedRows = state(rootView(() => val(currentRows)))
  /** 一次交付成对的完整行列顺序；已退出的作用域在旧坐标上先逐项释放。 */
  const coordinates = createState<{ rows: string[]; columns: TableColumnKey[] } | undefined>(undefined, { ownedWrite: true })
  /** 只有虚拟模式切换才改变坐标来源，更新同一模式下的配置不应重建索引。 */
  const isVirtual = createMemo(() => !!val(props.virtual))
  const rowKeys = state(() => isVirtual() ? val(coordinates)?.rows ?? val(requestedRows) : val(requestedRows))
  const columnKeys = state(() => isVirtual() ? val(coordinates)?.columns ?? val(requestedColumns) : val(requestedColumns))
  /**
   * 带类型编码的完整尺寸身份。
   */
  const columnIds = source(columnKeys, keys => keys.map(key => JSON.stringify([typeof key, key])))
  /** 已交付的绝对位置与真实 Grid/ARIA 行号共用此映射。 */
  const rowIndexByKey = source(rowKeys, keys => new Map(keys.map((key, index) => [key, index])))
  /** 当前列的绝对索引。 */
  const columnIndexByKey = source(columnKeys, keys => new Map(keys.map((key, index) => [key, index])))
  return {
    currentRows, currentColumns, requestedRows, requestedColumns, coordinates,
    rowKeys, columnKeys, columnIds, rowIndexByKey, columnIndexByKey,
  }
}

/** 最新输入、待发布顺序和已显示坐标的响应式来源。 */
export type Coordinates = ReturnType<typeof createCoordinates>
