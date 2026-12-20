/**
 * Table 已挂载的行、表头与正文格。
 *
 * 行键对应稳定行实例，表头和每行各自保有已挂载的列键。成员增减后发布同一集合，
 * For 读取这份集合，按完整业务顺序展示仍有效的行列。
 *
 * 普通表格整批对齐成员；虚拟表格先发布可见行，再回收离屏成员和补齐预留，保留焦点所在的格子。
 */
import { createState, state, val, type Source, type State } from '@/foundation'
import type { TableItemWork } from './work-scheduler'
import type { TableColumnKey } from './Table.prop'

/** 以业务列序为准，把已挂载的列交给 For。 */
class MountedColumns {
  /** 同步查重，可在框架提交前判断某列是否已经准备。 */
  #keys = new Set<TableColumnKey>()
  /** 增减列键后发布原集合；即使引用相同，For 也要重新读取有序列。 */
  #publishedKeys = createState(this.#keys, { equals: false, ownedWrite: true })

  /**
   * 按整张表的列顺序显示已挂载的单元格。
   * @param order - 按列键查当前位置，列序变动后重新读取
   */
  constructor(private order: Source<Map<TableColumnKey, number>>) {}

  /**
   * 按当前列序列出已发布的列，跳过已删除的列。
   * @returns 排好序的列键
   */
  readOrderedKeys() {
    /** 本次渲染采用的完整业务列序。 */
    const order = val(this.order)
    return [...val(this.#publishedKeys)].filter(key => order.has(key)).sort((a, b) => order.get(a)! - order.get(b)!)
  }

  /**
   * 检查这一行还有没有缺的单元格。
   * @param keys - 要显示的列键
   * @returns 任意一列尚未挂载时为 true
   */
  needs(keys: TableColumnKey[]) { return keys.some(key => !this.#keys.has(key)) }

  /**
   * 挂载一个单元格。已有的跳过。
   * @param key - 要挂载的列标识
   * @returns 本次是否新增单元格
   */
  mountOne(key: TableColumnKey) {
    if (this.#keys.has(key)) return false
    this.#keys.add(key)
    this.#publishedKeys.set(this.#keys)
    return true
  }

  /**
   * 按顺序补挂一个单元格，跳过已挂载的列。
   * @param keys - 依次尝试的列键
   * @returns 还有列没挂载时返回 continue，否则返回 undefined
   */
  mountNext(keys: TableColumnKey[]) {
    for (const key of keys) if (this.mountOne(key)) break
    if (this.needs(keys)) return 'continue' as const
  }

  /**
   * 判断这一行要不要安排回收。
   * @param allowed - 需要保留的列键
   * @returns 有已挂载的列超出保留范围时为 true
   */
  outside(allowed: Set<TableColumnKey>) { return !this.#keys.isSubsetOf(allowed) }

  /**
   * 每行在自己的回收任务中统一释放离开的列；持有焦点的格子保留在原处。
   * @param keep - 仍在窗口内的列
   */
  releaseOutside(keep: (key: TableColumnKey) => boolean) {
    const size = this.#keys.size
    for (const key of this.#keys) if (!keep(key)) this.#keys.delete(key)
    if (this.#keys.size !== size) this.#publishedKeys.set(this.#keys)
  }

  /**
   * 普通模式一次发布全部列。只有顺序改变时，读端直接跟随新的列序。
   * @param columns - 需要完整显示的列
   */
  mountAll(columns: Set<TableColumnKey>) {
    if (this.#keys.size === columns.size && this.#keys.isSubsetOf(columns)) return
    this.#keys.clear()
    for (const key of columns) this.#keys.add(key)
    this.#publishedKeys.set(this.#keys)
  }
}

/** 每个挂载行只持有稳定身份、列集合和绝对行号。 */
export interface MountedTableRow {
  /** 完整数据中的稳定行身份。 */
  key: string
  /** 已挂载的正文列。 */
  columns: MountedColumns
  /** 当前完整数据中的零基行号。 */
  index: State<number>
}

/** 行列顺序和根节点决定哪些成员可见、哪些焦点要保留。 */
interface TableMountSources {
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
  /** 待挂载的行范围，含起点、不含终点，包含视口外预留的行。 */
  range: {
    /** 完整数据中的零基起始行。 */
    rowStart: number
    /** 结束行下标，不包含这一行。 */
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
 * @param arg1 - 行列顺序、列标识和表格根节点
 * @returns 当前表格的行列挂载管理器
 * @example
 * const mounts = createMounts(sources) // 管理本表的已挂载行列
 */
export function createMounts({ rowOrder, columnKeys, columnOrder, root }: TableMountSources) {
  /** 稳定行条目只在第一次挂载时创建，离屏回收后移除。 */
  const entries = new Map<string, MountedTableRow>()
  /** 行增减后通知表体重新读取原 Map；增减单格只发布所属行的列集合。 */
  const publishedRows = createState(entries, { equals: false, ownedWrite: true })
  /** 表头与正文采用相同的补建、回收和列序投影。 */
  const headers = new MountedColumns(columnOrder)

  /**
   * 为尚未出现的行键登记绝对索引。调用方决定在本片或整批完成后发布。
   * @param key - 行标识
   * @param index - 表内绝对行号
   * @returns 新建的行实例
   */
  function addRow(key: string, index: number) {
    /** 新行从当前坐标开始；列会随对应挂载模式加入。 */
    const entry: MountedTableRow = {
      key,
      columns: new MountedColumns(columnOrder),
      index: state(() => val(rowOrder).get(key) ?? index),
    }
    entries.set(key, entry)
    return entry
  }

  /**
   * 从活动元素向本表根查找。嵌套表的焦点应保留外层承载它的格与行。
   * @returns 焦点所在的行键和列键，未命中的字段为空
   * @example
   * readFocus() // 在单元格内聚焦时取得对应的行键和列键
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
     * 坐标切换前逐项收回消失的业务身份。留下的行列随后一次采用同一份新坐标。
     * @param rows - 仍有效的行
     * @param columns - 仍有效的列
     * @returns 回收失效行列的任务序列
     * @example
     * mounts.retireMissing(rows, columns) // 迭代时取得回收任务
     */
    *retireMissing(rows: Set<string>, columns: Set<TableColumnKey>): Generator<TableItemWork> {
      if (headers.outside(columns)) yield {
        key: 'retire-headers', kind: 'structure', publish() { headers.releaseOutside(key => columns.has(key)) },
      }
      for (const [key, row] of entries) {
        if (rows.has(key) && !row.columns.outside(columns)) continue
        yield {
          key: JSON.stringify(['retire', key]), kind: 'structure',
          // 释放不再使用的行或列
          publish() {
            if (rows.has(key)) row.columns.releaseOutside(column => columns.has(column))
            else { entries.delete(key); publishedRows.set(entries) }
          },
        }
      }
    },

    /**
     * 按当前行号排列已发布的行。
     * @returns 交给 For 渲染的行列表
     */
    readRows() {
      return [...val(publishedRows).values()].sort((a, b) => val(a.index) - val(b.index))
    },
    /**
     * 读取已经就绪的表头列。
     * @returns 仍有定义的表头列键，按当前列序排列
     */
    readHeaderKeys() {
      return headers.readOrderedKeys()
    },
    /**
     * 普通表格在一次更新中对齐完整行列，保留仍有效的行实例。
     * @param order - 最新行序
     * @param columns - 完整列列表
     * @example
     * mounts.mountAll(order, columns) // 同步显示全部行列
     */
    mountAll(order: Map<string, number>, columns: TableColumnKey[]) {
      /** 离屏删除与同一轮新增可能数目相同，分别识别这两种成员变化。 */
      let removed = false
      for (const key of entries.keys()) {
        if (!order.has(key)) {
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
        const row = entries.get(key) ?? addRow(key, index)
        row.columns.mountAll(allColumns)
      }
      if (removed || entries.size !== retainedCount) publishedRows.set(entries)
    },
    /**
     * 为一个窗口保留工作进度。先按可见行交付正文；新视口可读后，分段回收失效成员再逐格预建。
     * 位置或业务身份变化时由 Table 换用新窗口；未变化时从上一项继续。
     * @param arg1 - 目标行列范围和实际可见区域
     * @returns 按可见性排序的挂载和回收任务
     * @example
     * const tasks = mounts.windowMembers(windowRange) // 迭代时先给出可见区域的任务
     */
    *windowMembers({ rowKeys, range: { rowStart, rowEnd }, visibleRows, visibleColumns, columns }: TableMountWindow): Generator<TableItemWork> {
      /**
       * 创建任务描述时不挂载格子。
       * @param index - 绝对行号
       * @param keys - 需要显示的列
       * @param kind - 可见任务或预留任务
       * @returns 指定行的单元格任务序列
       * @example
       * const tasks = build(0, keys, 'visible') // 迭代时才为首行生成所需任务
       */
      function* build(index: number, keys: TableColumnKey[], kind: 'visible' | 'reserve') {
        const key = rowKeys[index]
        const existing = entries.get(key)
        if (!keys.length || (existing && !existing.columns.needs(keys) && val(existing.index) === index)) return
        let cursor = 0
        yield {
          key: JSON.stringify([kind, key]), kind,
          /**
           * 逐列检查，每次最多给当前行补一个单元格。
           * @returns 还有列没检查时为 'continue'，否则为 undefined
           */
          publish() {
            const existing = entries.get(key)
            const row = existing ?? addRow(key, index)
            while (cursor < keys.length) {
              if (row.columns.mountOne(keys[cursor++])) break
            }
            if (!existing) publishedRows.set(entries)
            if (cursor < keys.length) return 'continue' as const
          },
        }
      }
      /** 固定表头和可见行先交付，未准备的远端只在停稳后进入这份工作序列。 */
      if (headers.needs(visibleColumns)) yield { key: 'header', kind: 'visible', publish: () => headers.mountNext(visibleColumns) }
      for (let index = visibleRows.start; index < visibleRows.end; index++) yield* build(index, visibleColumns, 'visible')
      const keepColumns = new Set(columns)
      const keepRows = new Set(rowKeys.slice(rowStart, rowEnd))
      if (headers.outside(keepColumns)) yield { key: 'release-header', publish() { headers.releaseOutside(key => keepColumns.has(key)) } }
      for (const [key, row] of entries) {
        if (keepRows.has(key) && !row.columns.outside(keepColumns)) continue
        yield {
          key: JSON.stringify(['release', key]),
          // 收回窗口外且未持有焦点的节点
          publish() {
            const inWindow = keepRows.has(key)
            const focus = readFocus()
            if (!inWindow && !(focus.row === key && val(rowOrder).has(key))) {
              entries.delete(key)
              publishedRows.set(entries)
            } else {
              // 保留窗口内和仍有焦点的单元格
              row.columns.releaseOutside(column => (inWindow && keepColumns.has(column)) ||
                (focus.row === key && focus.column === column))
            }
          },
        }
      }
      if (headers.needs(columns)) yield { key: 'reserve-header', kind: 'reserve', publish: () => headers.mountNext(columns) }
      /** 已有整屏内容后，预建最靠近阅读位置的行。 */
      const indices = Array.from({ length: rowEnd - rowStart }, (_, offset) => rowStart + offset)
        .sort((a, b) => Math.abs(a - visibleRows.start) - Math.abs(b - visibleRows.start))
      for (const index of indices) yield* build(index, columns, 'reserve')
    },
  }
}

/** 挂载集合与成员发布任务的入口。 */
export type Mounts = ReturnType<typeof createMounts>
