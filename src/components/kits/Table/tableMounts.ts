/**
 * Table 已挂载的行、表头与正文格。
 *
 * 行键对应稳定行实例，表头和每行各自保有已挂载的列键。成员增减后发布同一集合，
 * For 读取这份集合，按完整业务顺序展示仍有效的行列。
 *
 * 普通表格整批对齐成员；虚拟表格先发布可见行，再回收离屏成员和补齐预留，保留焦点所在的格子。
 */
import { createState, state, val, type Source, type State } from '@/foundation'
import type { TableItemWork } from './tableWorkScheduler'
import type { TableColumnKey } from './Table.prop'

/** Table 内部的记录视图；公开组件仍保留调用方记录的精确字段类型。 */
export type TableDataRow = Record<TableColumnKey, unknown>

/** 以业务列序为准，把已挂载的列交给 For。 */
class MountedColumns {
  /** 同步查重，可在框架提交前判断某列是否已经准备。 */
  #keys = new Set<TableColumnKey>()
  /** 增减列键后发布原集合；即使引用相同，For 也要重新读取有序列。 */
  #publishedKeys = createState(this.#keys, { equals: false, ownedWrite: true })

  /**
   * 与完整业务列共用“列键到绝对位置”的映射，列定义变化时保持显示顺序。
   */
  constructor(private order: Source<Map<TableColumnKey, number>>) {}

  /**
   * 只展示仍在完整列定义中的成员，次序与当前业务列序相同。
   */
  readOrderedKeys() {
    /** 本次渲染采用的完整业务列序。 */
    const order = val(this.order)
    return [...val(this.#publishedKeys)].filter(key => order.has(key)).sort((a, b) => order.get(a)! - order.get(b)!)
  }

  /** 此行或表头尚缺哪些列，由本身的挂载集合判断。 */
  needs(keys: TableColumnKey[]) { return keys.some(key => !this.#keys.has(key)) }

  /** 行任务每次提交一个确实缺少的格子，保留让出输入的边界。 */
  mountOne(key: TableColumnKey) {
    if (this.#keys.has(key)) return false
    this.#keys.add(key)
    this.#publishedKeys.set(this.#keys)
    return true
  }

  /** 表头也按列经过检查点，已有列不重复提交。 */
  mountNext(keys: TableColumnKey[]) {
    for (const key of keys) if (this.mountOne(key)) break
    if (this.needs(keys)) return 'continue' as const
  }

  /** 无格子需要退出时，不为这一行建立回收任务。 */
  outside(allowed: Set<TableColumnKey>) { return !this.#keys.isSubsetOf(allowed) }

  /** 每行在自己的回收任务中统一释放离开的列；持有焦点的格子保留在原处。 */
  releaseOutside(keep: (key: TableColumnKey) => boolean) {
    const size = this.#keys.size
    for (const key of this.#keys) if (!keep(key)) this.#keys.delete(key)
    if (this.#keys.size !== size) this.#publishedKeys.set(this.#keys)
  }

  /**
   * 普通模式一次发布全部列。只有顺序改变时，读端直接跟随新的列序。
   */
  mountAll(columns: Set<TableColumnKey>) {
    if (this.#keys.size === columns.size && this.#keys.isSubsetOf(columns)) return
    this.#keys.clear()
    for (const key of columns) this.#keys.add(key)
    this.#publishedKeys.set(this.#keys)
  }
}

/** JSX 读取当前记录和绝对行号；退出数据的旧行保留最后有效的值以便释放。 */
export interface MountedTableRow {
  /** 完整数据中的稳定行身份。 */
  key: string
  /** 已挂载的正文列。 */
  columns: MountedColumns
  /** 本行最新原始记录。 */
  record: State<TableDataRow>
  /** 当前完整数据中的零基行号。 */
  index: State<number>
}

/** 每片窗口工作从当前数据取记录；行列顺序和根节点决定哪些成员可见、哪些焦点要保留。 */
interface TableMountSources {
  /** 为新挂载的行取得本次原始记录。 */
  data: Source<TableDataRow[]>
  /** 过滤已退出的数据，并给挂载行排序。 */
  rowOrder: Source<Map<string, number>>
  /** 从焦点格的绝对列号还原业务列键。 */
  columnKeys: Source<TableColumnKey[]>
  /** 表头和正文的挂载顺序可以不同，显示顺序由这一个映射决定。 */
  columnOrder: Source<Map<TableColumnKey, number>>
  /** 查找焦点时止于本表，嵌套表格仍能保住其外层承载格。 */
  root: Source<HTMLElement | undefined>
}

/** 一片工作所需的完整行身份、目标行区间及靠近视口的优先顺序。 */
interface TableMountWindow {
  /** 与完整记录数组逐项对应，使窗口内的绝对行号指回稳定身份。 */
  rowKeys: string[]
  /** 待挂载的首行到排他末行，含视口外预留。 */
  range: {
    /** 完整数据中的零基起始行。 */
    rowStart: number
    /** 完整数据中的排他末行。 */
    rowEnd: number
  }
  /** 首先补齐真正可见的行列；上下左右的预留只在它们之后构建。 */
  visibleRows: { start: number; end: number }
  visibleColumns: TableColumnKey[]
  /** 整个预建窗口的列键，含固定首列和两侧预留。 */
  columns: TableColumnKey[]
}

/**
 * 管理本表的稳定行实例与已挂载列。表体和表头分别读取本次已发布的成员。
 */
export function createTableMounts({ data, rowOrder, columnKeys, columnOrder, root }: TableMountSources) {
  /** 稳定行条目只在第一次挂载时创建，离屏回收后移除。 */
  const entries = new Map<string, MountedTableRow>()
  /** 行增减后通知表体重新读取原 Map；增减单格只发布所属行的列集合。 */
  const publishedRows = createState(entries, { equals: false, ownedWrite: true })
  /** 表头与正文采用相同的补建、回收和列序投影。 */
  const headers = new MountedColumns(columnOrder)

  /**
   * 为尚未出现的行键登记记录和绝对索引。调用方决定在本片或整批完成后发布。
   */
  function addRow(key: string, index: number, record: TableDataRow) {
    /** 新行从当前记录开始；列会随对应挂载模式加入。 */
    const entry: MountedTableRow = {
      key,
      columns: new MountedColumns(columnOrder),
      record: createState(record, { ownedWrite: true }),
      index: state(() => val(rowOrder).get(key) ?? index),
    }
    entries.set(key, entry)
    return entry
  }

  /**
   * 从活动元素向本表根查找。嵌套表的焦点应保留外层承载它的格与行。
   */
  function readFocus() {
    /** 活动元素所在的最外层本表单元格。 */
    let cell: Element | undefined
    /** 持有该格的本表行。 */
    let row: Element | undefined
    /** 只在本表根以内追溯祖先。 */
    const boundary = val(root)
    for (let element = document.activeElement; element && element !== boundary; element = element.parentElement) {
      if (element.classList.contains('Table-cell')) cell = element
      if (element.classList.contains('Table-row')) row = element
    }
    return {
      row: row?.getAttribute('data-row-key'),
      column: cell ? val(columnKeys)[Number(cell.getAttribute('aria-colindex')) - 1] : undefined,
    }
  }

  /** 已有行每次交付前取得最新记录和绝对位置。数据已退出时禁止它的迟到内容发布。 */
  function synchronizeRow(row: MountedTableRow) {
    const index = val(rowOrder).get(row.key)
    if (index === undefined) return false
    const record = val(data)[index]
    if (val(row.record) !== record) row.record.set(record)
    return true
  }

  return {
    synchronizeRow,
    /** 坐标切换前逐项收回消失的业务身份。留下的行列随后一次采用同一份新坐标。 */
    *retireMissing(rows: Set<string>, columns: Set<TableColumnKey>): Generator<TableItemWork> {
      if (headers.outside(columns)) yield {
        key: 'retire-headers', structure: true, publish() { headers.releaseOutside(key => columns.has(key)) },
      }
      for (const [key, row] of entries) {
        if (rows.has(key) && !row.columns.outside(columns)) continue
        yield {
          key: JSON.stringify(['retire', key]), structure: true,
          publish() {
            if (rows.has(key)) row.columns.releaseOutside(column => columns.has(column))
            else { entries.delete(key); publishedRows.set(entries) }
          },
        }
      }
    },

    /**
     * For 只消费已交付的行。按行退出使旧作用域的清理也能在两次提交之间响应滚动。
     */
    readRows() {
      return [...val(publishedRows).values()].sort((a, b) => val(a.index) - val(b.index))
    },
    /**
     * 只交付已就绪且仍有定义的表头列。
     */
    readHeaderKeys() {
      return headers.readOrderedKeys()
    },
    /**
     * 普通表格在一次更新中对齐完整行列，保留仍有效的行实例。
     */
    mountTable(records: TableDataRow[], order: Map<string, number>, columns: TableColumnKey[]) {
      /** 离屏删除与同一轮新增可能数目相同，分别识别这两种成员变化。 */
      let removed = false
      for (const [key, row] of entries) {
        /** 同一身份在最新数据中的位置，退出的记录保留最后一次有效快照。 */
        const index = order.get(key)
        if (index !== undefined) {
          row.record.set(records[index])
        } else {
          entries.delete(key)
          removed = true
        }
      }
      /** 普通模式所有表头和正文共享完整列集。 */
      const allColumns = new Set(columns)
      headers.mountAll(allColumns)
      /** 剩下的行已同步，只需补充尚未出现的记录与列。 */
      const retainedCount = entries.size
      for (const [key, index] of order) {
        /** 已有行保留正文格实例，新行从本次记录开始。 */
        const row = entries.get(key) ?? addRow(key, index, records[index])
        row.columns.mountAll(allColumns)
      }
      if (removed || entries.size !== retainedCount) publishedRows.set(entries)
    },
    /**
     * 为一个窗口保留工作进度。先按可见行交付正文；新视口可读后，分段回收失效成员再逐格预建。
     * 位置或业务身份变化时由 Table 换用新窗口；未变化时从上一项继续。
     */
    *windowMembers({ rowKeys, range: { rowStart, rowEnd }, visibleRows, visibleColumns, columns }: TableMountWindow): Generator<TableItemWork> {
      /** 创建任务描述不创建 DOM。执行获准后才读取该业务行的当前原始记录。 */
      function* build(index: number, keys: TableColumnKey[], visible: boolean) {
        const key = rowKeys[index]
        const existing = entries.get(key)
        if (!keys.length || (existing && !existing.columns.needs(keys) && val(existing.record) === val(data)[index] && val(existing.index) === index)) return
        let cursor = 0
        yield {
          key: JSON.stringify([visible ? 'visible' : 'reserve', key]), visible,
          publish() {
            const existing = entries.get(key)
            const row = existing ?? addRow(key, index, val(data)[index])
            if (existing) synchronizeRow(row)
            while (cursor < keys.length) {
              if (row.columns.mountOne(keys[cursor++])) break
            }
            if (!existing) publishedRows.set(entries)
            if (cursor < keys.length) return 'continue' as const
          },
        }
      }
      /** 固定表头和可见行先交付，未准备的远端只在停稳后进入这份工作序列。 */
      if (headers.needs(visibleColumns)) yield { key: 'header', visible: true, publish: () => headers.mountNext(visibleColumns) }
      for (let index = visibleRows.start; index < visibleRows.end; index++) yield* build(index, visibleColumns, true)
      const keepColumns = new Set(columns)
      const keepRows = new Set(rowKeys.slice(rowStart, rowEnd))
      if (headers.outside(keepColumns)) yield { key: 'release-header', publish() { headers.releaseOutside(key => keepColumns.has(key)) } }
      for (const [key, row] of entries) {
        if (keepRows.has(key) && !row.columns.outside(keepColumns)) continue
        yield {
          key: JSON.stringify(['release', key]),
          publish() {
            const inWindow = keepRows.has(key)
            const focus = readFocus()
            if (!inWindow && !(focus.row === key && val(rowOrder).has(key))) {
              entries.delete(key)
              publishedRows.set(entries)
            } else {
              row.columns.releaseOutside(column => (inWindow && keepColumns.has(column)) ||
                (focus.row === key && focus.column === column))
            }
          },
        }
      }
      if (headers.needs(columns)) yield { key: 'reserve-header', publish: () => headers.mountNext(columns) }
      /** 已有整屏内容后，预建最靠近阅读位置的行。 */
      const indices = Array.from({ length: rowEnd - rowStart }, (_, offset) => rowStart + offset)
        .sort((a, b) => Math.abs(a - visibleRows.start) - Math.abs(b - visibleRows.start))
      for (const index of indices) yield* build(index, columns, false)
    },
  }
}

