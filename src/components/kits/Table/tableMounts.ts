/**
 * Table 已挂载的行、表头与正文格。
 *
 * 行键对应稳定行实例，表头和每行各自保有已挂载的列键。成员增减后发布同一集合，
 * For 读取这份集合，按完整业务顺序展示仍有效的行列。
 *
 * 普通表格整批对齐成员；虚拟表格每次只补或收一项，并保留焦点所在的格子。
 */
import { createState, val, type Source, type State } from '@/foundation'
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

  /**
   * 依优先顺序补一列。返回 true 表示这一片已产生真实的内容工作。
   */
  mountOne(wanted: TableColumnKey[]) {
    for (const key of wanted) {
      if (this.#keys.has(key)) continue
      this.#keys.add(key)
      this.#publishedKeys.set(this.#keys)
      return true
    }
    return false
  }

  /**
   * 退出第一个不再需要的列；调用方可保留视口外仍持有焦点的单元格。
   */
  releaseOne(keep: (key: TableColumnKey) => boolean) {
    for (const key of this.#keys) {
      if (keep(key)) continue
      this.#keys.delete(key)
      this.#publishedKeys.set(this.#keys)
      return true
    }
    return false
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
  /** 第一条可见记录在完整数据中的绝对索引，决定预留区内的补建优先级。 */
  visibleRowIndex: number
  /** 固定首列在前，其余列按距视口的远近排列。 */
  columnsByPriority: TableColumnKey[]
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
      index: createState(index, { ownedWrite: true }),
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

  return {
    /**
     * 已退出完整数据的行立即从视图消失，释放后台条目可以等到下一片。
     */
    readRows() {
      /** 退出完整数据的身份在本次渲染中立即过滤。 */
      const order = val(rowOrder)
      return [...val(publishedRows).values()].filter(row => order.has(row.key)).sort((a, b) => order.get(a.key)! - order.get(b.key)!)
    },
    /**
     * 只交付已就绪且仍有定义的表头列。
     */
    readHeaderKeys() {
      return headers.readOrderedKeys()
    },
    /**
     * 更新存活行的记录和绝对索引。省略列集合时保留当前挂载窗口；传入完整列就整批对齐，空数组会清空列。
     */
    syncRows(records: TableDataRow[], order: Map<string, number>, mountAllColumns?: TableColumnKey[]) {
      /** 离屏删除与同一轮新增可能数目相同，分别识别这两种成员变化。 */
      let removed = false
      for (const [key, row] of entries) {
        /** 同一身份在最新数据中的位置，退出的记录保留最后一次有效快照。 */
        const index = order.get(key)
        if (index !== undefined) {
          row.record.set(records[index])
          row.index.set(index)
        } else if (mountAllColumns) {
          entries.delete(key)
          removed = true
        }
      }
      if (!mountAllColumns) return
      /** 普通模式所有表头和正文共享完整列集。 */
      const allColumns = new Set(mountAllColumns)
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
     * 先补表头与离视口最近的正文，再逐个退出无需保留的列和行。返回本片实际完成的工作。
     */
    updateWindowMember({ rowKeys, range: { rowStart, rowEnd }, visibleRowIndex, columnsByPriority }: TableMountWindow) {
      if (headers.mountOne(columnsByPriority)) return 'built'
      /** 首次数据样本到来后，先补最接近可见首行的记录。 */
      const rowIndices = Array.from({ length: rowEnd - rowStart }, (_, offset) => rowStart + offset)
        .sort((a, b) => Math.abs(a - visibleRowIndex) - Math.abs(b - visibleRowIndex))
      /** 所有待补行都使用这次工作时的原始数据。 */
      const records = val(data)
      for (const index of rowIndices) {
        /** 从窗口内的绝对行号取得稳定业务键。 */
        const key = rowKeys[index]
        /** 已有行保留内容实例，首次进入窗口才登记并发布这一行。 */
        let row = entries.get(key)
        if (!row) {
          row = addRow(key, index, records[index])
          publishedRows.set(entries)
        }
        if (row.columns.mountOne(columnsByPriority)) return 'built'
      }
      /** 目标列集合用于同时判断表头与各行正文。 */
      const wantedColumns = new Set(columnsByPriority)
      if (headers.releaseOne(key => wantedColumns.has(key))) return 'recycled'
      /** 目标行以稳定行键表示，行号可随数据前插改变。 */
      const wantedRows = new Set(rowKeys.slice(rowStart, rowEnd))
      /** 仅在确需回收时读取焦点，一次祖先追溯供各候选共用。 */
      const focus = readFocus()
      for (const [key, row] of entries) {
        /** 目标外行逐格释放，最后再退出整行。 */
        const inWindow = wantedRows.has(key)
        /** 行身份已经退出完整数据时，无需保留其旧焦点。 */
        const focused = focus.row === key && val(rowOrder).has(key)
        if (row.columns.releaseOne(column => (inWindow && wantedColumns.has(column)) || (focused && column === focus.column))) {
          return 'recycled'
        }
        if (!inWindow && !focused) {
          entries.delete(key)
          publishedRows.set(entries)
          return 'recycled'
        }
      }
      return 'settled'
    },
  }
}
