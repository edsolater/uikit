/**
 * Table 将调用方选定的记录和列呈现为二维表格。
 *
 * 根据 StableCell 的尺寸组织 Grid 布局和无障碍行列，处理表格的列宽与滚动。
 *
 * 启用二维虚拟渲染时，浏览器滚动已有内容，Table 在窗口边界或空闲时按需补齐缺少的行列。
 */
/**
 * TODO：大数据滚动已改善，但整帧 ≤8ms 目标仍未满足，真实 120Hz 效果仍待验证。
 * 示例入口：/examples/table，保留 1000 行 × 100 个指标列。
 */
import { createEffect, createState, source, onCleanup, state, For, val, untrack, omitProps, withDefault, type State, type Val, type Source } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit, type KitComponent, type KitProps, type KitController } from '../../tools/kit'
import { bindStyleConfig } from '../../tools/styleConfig'
import { clickable } from '../../plugins/kits/clickable/clickable'
import type { JSXable } from '../../tools/toJSX'
import {
  tablePropDefinition,
  componentName,
  type TableColumnKey,
  type TableProps,
  type TableController,
  type TableComponent,
} from './Table.prop'
import {
  tableStyleConfig,
  tableCellStyleConfig,
  tableHeaderStyleConfig,
  tableWindowStyleConfig,
  type TableCellStyleConfig,
  type TableHeaderStyleConfig,
} from './Table.style'
import { createTableAxis } from './tableAxis'
import { resolveTableColumnWidth, tableColumnTrack, allocateTableColumnWidth } from './tableColumnLayout'
import { StableCell } from '../StableCell/StableCell'
import { stableCellPropDefinition, type StableCellProps } from '../StableCell/StableCell.prop'
import { createStableCellMemory } from '../StableCell/stableCellMemory'

/** 内部记录视图，公开泛型入口仍保留字段关系。 */
type TableDataRow = Record<TableColumnKey, unknown>

/** 表格单元格只向尺寸容器提交记忆身份及就绪状态。 */
type TableCellSizeProps = Pick<StableCellProps, 'identity' | 'memory' | 'scope' | 'ready'>

/** 内部正文格的尺寸、样式与选择输入。 */
type TableCellProps = TableCellSizeProps & KitProps<{ $styleConfig: TableCellStyleConfig; controller: TableCellController }> & {
  /** 当前格是否接受选择。 */
  selectable?: Source<boolean | undefined>
  /** 选择当前格，记录及索引由 Table 解释。 */
  onSelect?: () => void
}

/** 表头独立解释样式，尺寸行为交给 StableCell。 */
type TableHeaderProps = TableCellSizeProps & KitProps<{ $styleConfig: TableHeaderStyleConfig; controller: TableHeaderController }>

/** 正文格仅增加选择输入，尺寸字段仍沿用 StableCell 的输入协议。 */
const tableCellPropDefinition = { ...stableCellPropDefinition, selectable: 'source', onSelect: 'only-through-prop' } as const
/** 内部表头控制字段由统一 Kit 协议生成。 */
type TableHeaderController = KitController<{ props: TableHeaderProps; propDefinition: typeof stableCellPropDefinition }>
/** 内部正文格控制字段由统一 Kit 协议生成。 */
type TableCellController = KitController<{ props: TableCellProps; propDefinition: typeof tableCellPropDefinition }>

/** 表头格拥有列头语义与自身 Token 覆盖，保持在 Table 文件内部。 */
const TableHeader: KitComponent<{ props: TableHeaderProps; controller: TableHeaderController }> = kit(
  {
    name: 'TableHeader',
    componentDescription: '表格列头',
    propDefinition: stableCellPropDefinition,
    $styleConfig: tableHeaderStyleConfig,
  },
  (props, { name }) => (
    <StableCell shadowProps={omitProps(props, '$styleConfig')} class={name} htmlProps={{ role: 'columnheader' }}>
      {props.children}
    </StableCell>
  ),
)

/** 正文格拥有选择交互、单元格语义及自身 Token 覆盖。 */
const TableCell: KitComponent<{ props: TableCellProps; controller: TableCellController }> = kit(
  {
    name: 'TableCell',
    componentDescription: '表格单元格',
    propDefinition: tableCellPropDefinition,
    $styleConfig: tableCellStyleConfig,
  },
  (props, { name }) => {
    const cellClickable = clickable({ onClick: () => props.onSelect?.() })
    return (
      <StableCell
        shadowProps={omitProps(props, '$styleConfig')}
        class={name}
        is={val(props.selectable) ? cellClickable : undefined}
        htmlProps={{ role: 'cell' }}
      >
        {props.children}
      </StableCell>
    )
  },
)

/** 分片挂载的行及其已准备列。 */
interface MountedRow {
  /** 完整数据中的稳定行身份。 */
  key: string
  /** 本行已经构建的内容列。 */
  columns: State<TableColumnKey[]>
  /** 已准备列的同步成员索引，不依赖框架提交时机。 */
  prepared: Set<TableColumnKey>
  /** 当前完整原始记录，退出时保留最后一次有效快照。 */
  record: State<TableDataRow>
  /** 当前完整数据的绝对索引。 */
  index: State<number>
}

/** 当前期望的二维窗口，终点不含。 */
interface TableRange {
  /** 首行索引。 */
  rowStart: number
  /** 末行排他索引。 */
  rowEnd: number
  /** 普通列首项，首列另外常驻。 */
  columnStart: number
  /** 普通列末项排他索引。 */
  columnEnd: number
}

/** 未提供持久身份的普通表格本页序号。 */
let tableSequence = 0

/**
 * 以同一条尺寸、身份和发布链维护普通及虚拟模式。
 */
const tableComponent: KitComponent<{
  props: TableProps<TableDataRow, TableColumnKey>
  controller: TableController<TableDataRow, TableColumnKey>
}> = kit(
  {
    name: componentName,
    componentDescription: '按列展示记录',
    propDefinition: tablePropDefinition,
    $styleConfig: tableStyleConfig,
  },
  (props, { name }) => {
    /** 当前滚动宿主。 */
    const root = createState<HTMLElement | undefined>(undefined, { ownedWrite: true })
    /** 尺寸发布次数，实际尺寸只在 StableCell 保存。 */
    const revision = createState(0, { ownedWrite: true })
    /** 表格视口的布局条件。 */
    const $viewportWidth = createState(0, { ownedWrite: true })
    /** 浏览器已分配的列宽。虚拟滚动和行高记忆应与屏幕上的列边界一致。 */
    const $allocatedWidths = createState<number[]>([], {
      ownedWrite: true,
      equals: (before, next) => before.length === next.length && before.every(($width, index) => $width === next[index]),
    })
    /** 当前 rem 的像素尺寸，虚拟列用它把阅读档位转换为滚动坐标。 */
    const rootFontSize = createState(Number.parseFloat(getComputedStyle(document.documentElement).fontSize), { ownedWrite: true })
    /** 普通表格无需调用方额外提供记录身份。 */
    const localKey = 'table-' + ++tableSequence
    /** 普通模式以原始记录身份维持节点。 */
    const localRowKeys = new Map<TableDataRow, string>()
    /** 普通记录本页序号。 */
    let rowSequence = 0

    /**
     * 取得原始记录的稳定身份，不使用窗口内序号。
     */
    const rowKey = (row: TableDataRow) => {
      if (props.virtual) return props.virtual.rowKey(row)
      /** 普通模式已登记的记录身份。 */
      let key = localRowKeys.get(row)
      if (!key) {
        key = String(++rowSequence)
        localRowKeys.set(row, key)
      }
      return key
    }

    /**
     * 业务完整列顺序。
     */
    const columnKeys = withDefault(props.keys, (): TableColumnKey[] => Object.keys(val(props.data)[0] ?? {}))
    /**
     * 带类型编码的完整尺寸身份。
     */
    const columnIds = source(columnKeys, keys => keys.map(key => JSON.stringify([typeof key, key])))
    /**
     * 完整行身份。
     */
    const rowKeys = state(() => val(props.data).map(rowKey))
    /**
     * 当前记录的绝对索引。
     */
    const rowIndexByKey = source(rowKeys, keys => new Map(keys.map((key, index) => [key, index])))
    /** 当前列的绝对索引。 */
    const columnIndexByKey = source(columnKeys, keys => new Map(keys.map((key, index) => [key, index])))
    /** 当前表实例归一后的配置来源，整份替换时字段节点继续跟随。 */
    const $styleConfig = props.$styleConfig
    /** 表头、正文和轨道按业务列键取同一份宽度来源。 */
    const $columnWidths = $styleConfig?.$columnWidths
    /** 阅读档位和内容宽度均需遵守的逐列下限。 */
    const $columnMinWidths = $styleConfig?.$columnMinWidths
    /** 按完整列顺序解释一次宽度，表头、正文与 Grid 使用同一份结果。 */
    const columnLayout = state(() => {
      /** 仅在该列未声明宽度时采用整表档位。 */
      const defaultPreset = val($styleConfig?.$defaultColumnWidth) ?? 'auto'
      return new Map(val(columnKeys).map(key => [
        key, resolveTableColumnWidth(val($columnWidths?.[key]), defaultPreset, val($columnMinWidths?.[key])),
      ]))
    })
    /** 完整列顺序同时决定 Grid 轨道和虚拟轴的下标。 */
    const orderedColumns = state(() => {
      const layout = val(columnLayout)
      return val(columnKeys).map(key => layout.get(key)!)
    })
    /** 保持既有持久键与布局条件。 */
    const scope = createState(
      () => {
        /** 已有记忆格式中的作用域公共部分。 */
        const parts = [
          props.virtual?.key ?? localKey,
          Math.floor(val($viewportWidth) / 32),
          val($styleConfig?.$compact),
          val($styleConfig?.$cellPadding),
          val($styleConfig?.$tableCellPadding),
          val($styleConfig?.$tableCellWhiteSpace),
          val($styleConfig?.$tableCellFontSize),
        ]
        return {
          width: JSON.stringify([parts[0], 'column', ...parts.slice(1)]),
          height: JSON.stringify([parts[0], 'row', ...parts.slice(1)]),
        }
      },
      { equals: (before, next) => before.width === next.width && before.height === next.height },
    )
    /**
     * 唯一尺寸权威；Table 不保存自然实测或均值。
     */
    const memory = createStableCellMemory(() => revision.set(value => value + 1))
    /** 完整几何，仅尺寸和业务输入改变时重新构造。 */
    const geometry = createState(
      () => {
        val(revision)
        /** 各列宽度约束与 StableCell 的自然宽估计逐项对应。 */
        const columns = val(orderedColumns)
        /** 由 Grid 解释的显式 CSS 宽度，可包含 rem 或 calc。 */
        const cssWidths = val($allocatedWidths)
        /** 将阅读档位换算为与自然尺寸相同的 CSS 像素。 */
        const pixelsPerRem = val(rootFontSize)
        const $layoutSizes = memory.read(val(columnIds), val(rowKeys), {
          groups: columns.map((_, index) => (index === 0 ? 'first-column' : 'data-column')),
          allocateWidths: (estimates, minimums) => estimates.map((width, index) =>
            allocateTableColumnWidth(columns[index], width, minimums[index], pixelsPerRem, cssWidths[index]),
          ),
        })
        return {
          rows: createTableAxis($layoutSizes.heights),
          columns: createTableAxis($layoutSizes.widths),
          widths: $layoutSizes.widths,
          heights: $layoutSizes.heights,
        }
      },
      {
        equals: (before, next) =>
          before.widths.length === next.widths.length &&
          before.heights.length === next.heights.length &&
          before.widths.every((size, index) => size === next.widths[index]) &&
          before.heights.every((size, index) => size === next.heights[index]),
      },
    )
    /** 当前挂载的行，逐格发布而非一次构造整个窗口。 */
    const mountedRows = createState<MountedRow[]>([], {
      ownedWrite: true,
      equals: (before, next) => before.length === next.length && before.every((entry, index) => entry === next[index]),
    })
    /**
     * 已退出完整数据的行不继续占用视图；回收索引由后台独立清理。
     */
    const liveRows = state(() => {
      const order = val(rowIndexByKey)
      return val(mountedRows).filter(entry => order.has(entry.key)).sort((a, b) => order.get(a.key)! - order.get(b.key)!)
    })
    /** 当前挂载表头。 */
    const mountedHeaders = createState<TableColumnKey[]>([], {
      ownedWrite: true,
      equals: (before, next) => before.length === next.length && before.every((key, index) => key === next[index]),
    })
    /**
     * 数据定义退出的列立即退出视图，不等待离屏回收去释放已失效的列作用域。
     */
    const liveHeaders = state(() => {
      const order = val(columnIndexByKey)
      return val(mountedHeaders).filter(key => order.has(key)).sort((a, b) => order.get(a)! - order.get(b)!)
    })
    /** 已准备表头的同步成员索引。 */
    const preparedHeaders = new Set<TableColumnKey>()
    /** 已创建行的稳定条目，离屏回收后移除。 */
    const entries = new Map<string, MountedRow>()
    /** 最新窗口需求；滚动只更新普通数字快照。 */
    let target: TableRange = { rowStart: 0, rowEnd: 1, columnStart: 0, columnEnd: 1 }
    /** 当前原生滚动位置。 */
    let top = 0
    /** 当前横向位置。 */
    let left = 0
    /** 前一观察时间。 */
    let timestamp = 0
    /** 前进方向的有限预留。 */
    let verticalLead = 0
    /** 横向有限预留。 */
    let horizontalLead = 0
    /** 已挂载内容覆盖的像素安全区。 */
    let coverage = { top: 0, bottom: 0, left: 0, right: 0 }
    /** 已准备的有效视口高度。 */
    let height = 0
    /** 已准备的有效视口宽度。 */
    let width = 0
    /** 当前表头高度。 */
    let headerHeight = 0
    /** 当前固定首列遮挡。 */
    let firstWidth = 0
    /** 唯一排队的空闲任务。 */
    let idle = 0
    /** 唯一排队的边界任务。 */
    let urgent = false
    /** 当前唯一待执行的真实内容任务。 */
    let queued = false
    /** 本片段的截止时间；后续任务开始时已包含前一格框架提交成本。 */
    let sliceEnd = 0
    /** 浏览器提供的当前空闲期限，累计使用不超过同帧 Table 的 3ms 预算。 */
    let idleEnd = 0
    /** 等待下一帧继续边界补建。 */
    let sliceFrame = 0
    /** 合并原生 scroll 通知后的唯一位置采样帧。 */
    let scrollFrame = 0
    /** 退出时取消浏览器任务，不向旧作用域发布。 */
    const taskAbort = new AbortController()
    /** 当前支持的浏览器原生任务调度器，不构造旧浏览器兼容路径。 */
    const taskScheduler = (
      globalThis as typeof globalThis & {
        scheduler: {
          postTask(
            task: () => void,
            options: { priority: 'user-blocking' | 'background'; signal: AbortSignal },
          ): Promise<void>
        }
      }
    ).scheduler
    /** 几何更新前的轴与身份。 */
    let published: { geometry: Val<typeof geometry>; rows: string[]; columns: TableColumnKey[] } | undefined
    /** 组件当前仍然存活。 */
    let active = true

    /**
     * 由完整几何计算当前预渲染目标，逐像素观察不运行本函数。
     */
    const updateTarget = () =>
      untrack(() => {
        /** 当前完整轴。 */
        const axes = val(geometry)
        /** 当前完整列。 */
        const keys = val(columnKeys)
        if (!memory.measured) {
          target = {
            rowStart: 0,
            rowEnd: Math.min(1, val(props.data).length),
            columnStart: 0,
            columnEnd: Math.min(1, keys.length - 1),
          }
          return
        }
        target = {
          rowStart: axes.rows.findIndexAt(Math.max(0, top - height - verticalLead)),
          rowEnd: Math.min(val(props.data).length, axes.rows.findIndexAt(top + 2 * height + verticalLead) + 1),
          columnStart: Math.max(
            0,
            axes.columns.findIndexAt(Math.max(0, left + firstWidth - width - horizontalLead)) - 1,
          ),
          columnEnd: Math.min(
            keys.length - 1,
            axes.columns.findIndexAt(left + firstWidth + 2 * width + horizontalLead),
          ),
        }
      })

    /**
     * 读取本次目标列，首列始终保留。
     */
    const wantedColumns = () =>
      untrack(() => {
        /** 当前完整列。 */
        const keys = val(columnKeys)
        /** 当前可见首列，用于优先补可见内容再补离屏余量。 */
        const visible = val(geometry).columns.findIndexAt(left + firstWidth)
        return [
          ...keys.slice(0, 1),
          ...keys
            .slice(1 + target.columnStart, 1 + target.columnEnd)
            .sort(
              (a, b) =>
                Math.abs(val(columnIndexByKey).get(a)! - visible) - Math.abs(val(columnIndexByKey).get(b)! - visible),
            ),
        ]
      })

    /**
     * 新行仅建立身份、记录和挂载成员；显示顺序由视图 State 派生。
     */
    const createRow = (key: string, index: number): MountedRow => ({
      key,
      columns: createState<TableColumnKey[]>([], {
        ownedWrite: true,
        equals: (before, next) => before.length === next.length && before.every((key, index) => key === next[index]),
      }),
      prepared: new Set(),
      record: createState(val(props.data)[index], { ownedWrite: true }),
      index: createState(index, { ownedWrite: true }),
    })

    /**
     * 发布一个真实内容创建单元；返回是否仍有缺失.
     */
    const buildOne = () =>
      untrack(() => {
        /** 最新目标列。 */
        const keys = wantedColumns()
        for (const key of keys)
          if (!preparedHeaders.has(key)) {
            preparedHeaders.add(key)
            mountedHeaders.set(current => [...current, key])
            return true
          }
        /** 最新完整行身份。 */
        const ids = val(rowKeys)
        /** 行创建同样先覆盖当前可见范围，再补上方和下方预留。 */
        const visible = val(geometry).rows.findIndexAt(top)
        /** 当前目标内按可见距离排序的行。 */
        const rowOrder = Array.from(
          { length: target.rowEnd - target.rowStart },
          (_, index) => target.rowStart + index,
        ).sort((a, b) => Math.abs(a - visible) - Math.abs(b - visible))
        for (const index of rowOrder) {
          /** 当前原始行身份。 */
          const key = ids[index]
          /** 当前已经创建的行。 */
          let entry = entries.get(key)
          if (!entry) {
            entry = createRow(key, index)
            entries.set(key, entry)
            mountedRows.set(current => [...current, entry!])
          }
          for (const column of keys)
            if (!entry.prepared.has(column)) {
              entry.prepared.add(column)
              entry.columns.set(current => [...current, column])
              return true
            }
        }
        return false
      })

    /**
     * 普通模式一次遍历完整行列，按 key 复用现有条目并直接发布成员。
     */
    const reconcileOrdinary = () =>
      untrack(() => {
        const keys = [...new Set(val(columnKeys))]
        const ids = val(rowKeys)
        const records = val(props.data)
        const rowOrder = val(rowIndexByKey)
        for (const [index, key] of ids.entries()) {
          let entry = entries.get(key)
          if (entry) {
            entry.record.set(records[index])
            entry.index.set(index)
          } else {
            entry = createRow(key, index)
            entries.set(key, entry)
          }
          entry.prepared = new Set(keys)
          entry.columns.set(keys)
        }
        for (const key of entries.keys()) if (!rowOrder.has(key)) entries.delete(key)
        preparedHeaders.clear()
        for (const key of keys) preparedHeaders.add(key)
        mountedHeaders.set(keys)
        mountedRows.set([...entries.values()])
      })

    /**
     * 完整目标准备并回收后，仅发布安全像素边界，不批量重发内容。
     */
    const publishCoverage = () =>
      untrack(() => {
        /** 已准备范围的实际像素边界。 */
        const axes = val(geometry)
        coverage = {
          top: axes.rows.offsets[target.rowStart] ?? 0,
          bottom: axes.rows.offsets[target.rowEnd] ?? 0,
          left: axes.columns.offsets[1 + target.columnStart] ?? 0,
          right: axes.columns.offsets[1 + target.columnEnd] ?? 0,
        }
      })

    /**
     * 每次只退出一个内容作用域，避免最后集中销毁整片旧窗口。
     */
    const recycleOne = () =>
      untrack(() => {
        /** 当前目标列。 */
        const columns = new Set(wantedColumns())
        /** 最新目标行。 */
        const rows = new Set(val(rowKeys).slice(target.rowStart, target.rowEnd))
        /** 焦点经过的当前表格格和行；嵌套内容向外追到本表格。 */
        let focusedCell: Element | undefined
        /** 焦点对应的当前表格行。 */
        let focusedRow: Element | undefined
        for (let element = document.activeElement; element && element !== val(root); element = element.parentElement) {
          if (element.classList.contains('Table-cell')) focusedCell = element
          if (element.classList.contains('Table-row')) focusedRow = element
        }
        /** 焦点格的完整列身份。 */
        const focusedKey = focusedCell
          ? val(columnKeys)[Number(focusedCell.getAttribute('aria-colindex')) - 1]
          : undefined
        for (const key of preparedHeaders)
          if (!columns.has(key)) {
            preparedHeaders.delete(key)
            mountedHeaders.set(current => current.filter(value => value !== key))
            return true
          }
        for (const entry of entries.values()) {
          /** 该行是否仍属于目标或持有当前焦点。 */
          const focused = focusedRow?.getAttribute('data-row-key') === entry.key && val(rowIndexByKey).has(entry.key)
          for (const key of entry.prepared)
            if (!(rows.has(entry.key) && columns.has(key)) && !(focused && key === focusedKey)) {
              entry.prepared.delete(key)
              entry.columns.set(current => current.filter(value => value !== key))
              return true
            }
          if (!rows.has(entry.key) && !focused && entry.prepared.size === 0) {
            entries.delete(entry.key)
            mountedRows.set(current => current.filter(value => value !== entry))
            return true
          }
        }
        return false
      })

    /**
     * 在浏览器空闲预算内补一片，片间让出任务和绘制机会。
     */
    const fillIdle = (deadline: IdleDeadline) => {
      idle = 0
      if (!active || deadline.timeRemaining() < 0.3) {
        requestIdle()
        return
      }
      sliceEnd = performance.now() + Math.min(1, deadline.timeRemaining())
      idleEnd = performance.now() + Math.min(3, deadline.timeRemaining())
      queueBuild()
    }

    /**
     * 空闲触发独立于边界触发，始终只排一份最新待办。
     */
    const requestIdle = () => {
      if (active && untrack(() => props.virtual) && !idle) idle = requestIdleCallback(fillIdle)
    }

    /**
     * 边界压力独立于 idle 推进；每个任务只建一格。
     */
    const queueBuild = () => {
      if (!active || !untrack(() => props.virtual) || queued) return
      queued = true
      void taskScheduler
        .postTask(
          () => {
            queued = false
            if (!active || !props.virtual) return
            updateTarget()
            /** 创建和销毁都是实际框架工作，均在同一条分片链内。 */
            const created = buildOne()
            if (!created) urgent = false
            if (!created && !recycleOne()) {
              publishCoverage()
              return
            }
            // 下一次任务在框架微任务提交之后运行，因此不会把最后一次大挂载藏在预算外。
            void taskScheduler
              .postTask(
                () => {
                  if (!active) return
                  if (performance.now() < sliceEnd) queueBuild()
                  else if (urgent) {
                    if (!sliceFrame)
                      sliceFrame = requestAnimationFrame(() => {
                        sliceFrame = 0
                        sliceEnd = performance.now() + 2
                        queueBuild()
                      })
                  } else if (performance.now() < idleEnd - 0.3) {
                    sliceEnd = Math.min(idleEnd, performance.now() + 1)
                    queueBuild()
                  } else requestIdle()
                },
                { priority: urgent ? 'user-blocking' : 'background', signal: taskAbort.signal },
              )
              .catch(handleTaskExit)
          },
          { priority: urgent ? 'user-blocking' : 'background', signal: taskAbort.signal },
        )
        .catch(handleTaskExit)
    }

    /**
     * 正常退出取消尚未开始的任务，其他任务错误仍直接暴露。
     */
    const handleTaskExit = (error: unknown) => {
      if (!taskAbort.signal.aborted) throw error
    }

    /**
     * 在合并采样帧取得位置，不把可能触发布局刷新的 scrollTop 读取放在 scroll 事件内。
     */
    const sampleScroll = (element: HTMLElement) => {
      /** 本次位置观察的时间。 */
      const now = performance.now()
      /** 当前原生纵向位置。 */
      const nextTop = element.scrollTop
      /** 当前原生横向位置。 */
      const nextLeft = element.scrollLeft
      /** 两次观察间隔。 */
      const elapsed = Math.max(1, now - timestamp)
      /** 本次纵向实际移动量。 */
      const vertical = nextTop - top
      /** 本次横向实际移动量。 */
      const horizontal = nextLeft - left
      verticalLead = Math.min(height, (Math.abs(vertical) / elapsed) * 120)
      horizontalLead = Math.min(width, (Math.abs(horizontal) / elapsed) * 120)
      top = nextTop
      left = nextLeft
      timestamp = now
      if (
        !urgent &&
        ((vertical < 0 && top < coverage.top + height / 2) ||
          (vertical > 0 && top + height > coverage.bottom - height / 2) ||
          (horizontal < 0 && left + firstWidth < coverage.left + width / 2) ||
          (horizontal > 0 && left + firstWidth + width > coverage.right - width / 2))
      ) {
        urgent = true
        sliceEnd = now + 2
        queueBuild()
      }
      requestIdle()
    }

    /**
     * scroll 同步路径只合并通知，浏览器继续移动已有内容。
     */
    const notifyScroll = (element: HTMLElement) => {
      if (!scrollFrame)
        scrollFrame = requestAnimationFrame(() => {
          scrollFrame = 0
          sampleScroll(element)
        })
    }

    createEffect(
      () =>
        [val(rowKeys), val(columnIds), val(props.data), val(scope), val(rowIndexByKey), props.virtual] as const,
      ([rows, columns, records, layoutScope, rowOrder, virtual]) => {
        memory.use(layoutScope)
        if (virtual) {
          for (const entry of entries.values()) {
            const index = rowOrder.get(entry.key)
            if (index !== undefined) {
              entry.record.set(records[index])
              entry.index.set(index)
            }
          }
        }
        memory.retain(
          new Set(columns),
          new Set(rows),
          new Set([JSON.stringify(['header']), ...rows.map(key => JSON.stringify(['row', key]))]),
        )
        requestIdle()
      },
    )
    createEffect(
      () => {
        const element = val(root)
        const next = val(geometry)
        const rows = val(rowKeys)
        const columns = val(columnKeys)
        /** 当前是否要为固定首列预留横向视口。 */
        const stickyFirstColumn = val($styleConfig?.$stickyFirstColumn)
        /** 当前是否要为固定表头预留纵向视口。 */
        const stickyHeader = val($styleConfig?.$stickyHeader)
        // compute 先于轨道的 DOM 写入，保留浏览器尚未按新滚动范围裁剪的位置。
        const scrollTop = element?.scrollTop ?? 0
        const scrollLeft = element?.scrollLeft ?? 0
        return { element, next, rows, columns, stickyFirstColumn, stickyHeader, scrollTop, scrollLeft, previous: published, previousFirstWidth: firstWidth }
      },
      ({ element, next, rows, columns, stickyFirstColumn, stickyHeader, scrollTop, scrollLeft, previous, previousFirstWidth }) => {
        if (!element) return
        // action 在轨道渲染后恢复旧身份与偏移，避免把已裁剪的位置再次套进旧轴。
        top = scrollTop
        left = scrollLeft
        if (previous) {
          const rowIndex = previous.geometry.rows.findIndexAt(top)
          const columnIndex = previous.geometry.columns.findIndexAt(left + previousFirstWidth)
          const nextRow = rows.indexOf(previous.rows[rowIndex])
          const nextColumn = columns.indexOf(previous.columns[columnIndex])
          if (nextRow >= 0)
            element.scrollTop = next.rows.offsets[nextRow] + top - previous.geometry.rows.offsets[rowIndex]
          else element.scrollTop = Math.min(top, Math.max(0, next.rows.offsets[rows.length] - height))
          if (left > 0 && nextColumn >= 0)
            element.scrollLeft = next.columns.offsets[nextColumn] + left - previous.geometry.columns.offsets[columnIndex]
          else if (nextColumn < 0)
            element.scrollLeft = Math.min(left, Math.max(0, next.columns.offsets[columns.length] - width - firstWidth))
          top = element.scrollTop
          left = element.scrollLeft
        }
        published = { geometry: next, rows, columns }
        /** 固定区域遮挡及视口仅在几何发布时读取。 */
        headerHeight = element.querySelector<HTMLElement>('.Table-header-cell')?.offsetHeight ?? 0
        firstWidth = stickyFirstColumn ? (next.widths[0] ?? 0) : 0
        width = Math.max(0, element.clientWidth - firstWidth)
        height = Math.max(0, element.clientHeight - (stickyHeader ? headerHeight : 0))
        requestIdle()
      },
    )
    /** 业务可覆盖完整模板，测量与渲染必须消费同一份轨道声明。 */
    const gridColumns = state(() => {
      const override = val($styleConfig?.$tableColumns)
      if (override !== undefined) return override
      const columns = val(orderedColumns)
      if (!props.virtual) return columns.map(tableColumnTrack).join(' ')
      const widths = val(geometry).widths
      return columns.map((column, index) => column.width === undefined ? widths[index] + 'px' : tableColumnTrack(column)).join(' ')
    })
    /** 即使总宽未变，切换档位也可能使各列边界移动。 */
    let requestLayoutRead: (() => void) | undefined
    createEffect(gridColumns, () => requestLayoutRead?.())
    createEffect(root, element => {
      if (!element) return
      /** 合并宿主与 Grid 尺寸通知的待发布帧。 */
      let resizeFrame = 0
      /**
       * 宿主大小变化单独更新布局条件。
       */
      const scheduleLayoutRead = () => {
        if (resizeFrame) return
        // 下一帧再发布布局，避免同轮状态更新使被观察 Grid 重排并引发观察循环。
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = 0
          /** 观察自然内容动画时，宿主未变就不重新进入布局作用域。 */
          $viewportWidth.set(element.clientWidth)
          rootFontSize.set(Number.parseFloat(getComputedStyle(element.ownerDocument.documentElement).fontSize))
          /** 浏览器已解析的实际 Grid 轨道，包括 rem、calc 等约束。 */
          const $columnTracks = getComputedStyle(element.querySelector('.Table-grid')!)
            .gridTemplateColumns.split(' ')
            .map(Number.parseFloat)
          $allocatedWidths.set($columnTracks)
          width = Math.max(0, element.clientWidth - firstWidth)
          height = Math.max(0, element.clientHeight - (val($styleConfig?.$stickyHeader) ? headerHeight : 0))
          requestIdle()
        })
      }
      requestLayoutRead = scheduleLayoutRead
      const observer = new ResizeObserver(scheduleLayoutRead)
      observer.observe(element)
      observer.observe(element.querySelector('.Table-grid')!)
      return () => {
        requestLayoutRead = undefined
        cancelAnimationFrame(resizeFrame)
        observer.disconnect()
      }
    })
    onCleanup(() => {
      active = false
      cancelIdleCallback(idle)
      cancelAnimationFrame(sliceFrame)
      cancelAnimationFrame(scrollFrame)
      taskAbort.abort()
      memory.dispose()
    })

    /** 完整轨道承担未挂载内容的滚动空间。 */
    const $gridStyle = bindStyleConfig(tableWindowStyleConfig, {
      get $styleConfig() {
        return {
          $columns: val(gridColumns),
          $rows: val($styleConfig?.$tableRows) ??
            'auto ' +
            (props.virtual
              ? val(geometry).heights.map($rowHeight => `${$rowHeight}px`).join(' ')
              : 'repeat(' + val(props.data.length) + ',auto)'),
        }
      },
    })

    /**
     * 构造一个表头，尺寸交给同一 StableCell 控制器。
     */
    const renderHeader = <Key extends TableColumnKey,>(key: Key) => (
      <TableHeader
        memory={memory}
        scope={scope}
        identity={{ widthKey: JSON.stringify([typeof key, key]), source: JSON.stringify(['header']) }}
        class="Table-header-cell"
        $column={val(columnIndexByKey).get(key)! + 1}
        $row={1}
        $width={val(columnLayout).get(key)?.width}
        $minWidth={$columnMinWidths?.[key]}
        $styleConfig={$styleConfig?.$headerStyleConfig}
        htmlProps={{ 'aria-colindex': val(columnIndexByKey).get(key)! + 1 }}
      >
        {props.renderParts?.tableHead?.[key]?.(key) ?? key}
      </TableHeader>
    )

    /**
     * 原始记录及绝对索引始终从完整数据取得，不绑定窗口位置。
     */
    const renderCell = <Key extends TableColumnKey,>(entry: MountedRow, key: Key) => {
      /**
       * 是否为业务声明的可选列。
       */
      const selectable = state(() => !!props.onCellSelect && !!val(props.selectableColumns)?.includes(key))
      return (
        <TableCell
          memory={memory}
          scope={scope}
          identity={{
            widthKey: JSON.stringify([typeof key, key]),
            source: JSON.stringify(['row', entry.key]),
            heightKey: entry.key,
          }}
          class="Table-cell"
          selectable={selectable}
          onSelect={() => props.onCellSelect?.({ row: val(entry.record), rowIndex: val(entry.index), columnKey: key })}
          $column={val(columnIndexByKey).get(key)! + 1}
          $row={val(entry.index) + 2}
          $width={val(columnLayout).get(key)?.width}
          $minWidth={$columnMinWidths?.[key]}
          $intensity={props.cellIntensity?.[key]?.(val(entry.record), val(entry.index))}
          $styleConfig={$styleConfig?.$cellStyleConfig}
          htmlProps={{
            'aria-colindex': val(columnIndexByKey).get(key)! + 1,
            'attr:title': props.cellTitle?.[key]?.(val(entry.record), val(entry.index)),
            'data-intensity': !!props.cellIntensity?.[key],
            'attr:aria-label': val(selectable) ? props.cellAriaLabel?.[key]?.(val(entry.record), val(entry.index)) : undefined,
            'attr:aria-current':
              val(selectable)
                ? String(val(props.cellSelection)?.rowIndex === val(entry.index) && val(props.cellSelection)?.columnKey === key)
                : undefined,
          }}
        >
          {/* 默认内容直接交付行中已有的字段，避免每个访问过的格子都缓存一个字段 State。 */}
          {props.renderParts?.tableCell?.[key]?.(
            val(entry.record)[key], key, val(entry.record), val(entry.index),
          ) ?? (val(entry.record)[key] as JSXable)}
        </TableCell>
      )
    }

    /** 普通表格同步挂载全部内容，虚拟模式由后台逐格补齐。 */
    createEffect(
      () => [props.virtual, val(rowKeys), val(columnKeys)] as const,
      ([virtual]) =>
        untrack(() => {
          if (virtual) {
            requestIdle()
            return
          }
          reconcileOrdinary()
        }),
    )

    return (
      <Piv
        shadowProps={props}
        class={name}
        domRef={element => {
          root.set(element)
        }}
        on={{
          scroll: ({ element }) => {
            if (props.virtual) notifyScroll(element)
          },
          scrollend: requestIdle,
          focusout: requestIdle,
        }}
      >
        <Piv
          class="Table-grid"
          shadowProps={$gridStyle}
          htmlProps={{
            'role': 'table',
            'aria-rowcount': val(props.data.length) + 1,
            'aria-colcount': columnKeys.length,
          }}
        >
          <Piv class="Table-header" htmlProps={{ 'role': 'row', 'aria-rowindex': 1 }}>
            <For each={liveHeaders} keyed={key => key}>
              {key => renderHeader(untrack(key))}
            </For>
          </Piv>
          <Piv class="Table-body" htmlProps={{ role: 'rowgroup' }}>
            <For each={liveRows}>
              {entry => (
                <Piv
                  class="Table-row"
                  htmlProps={{
                    'role': 'row',
                    'data-row-key': entry.key,
                    'aria-rowindex': val(entry.index) + 2,
                  }}
                >
                  <For
                    each={val(entry.columns)
                      .filter(key => val(columnIndexByKey).has(key))
                      .sort((a, b) => val(columnIndexByKey).get(a)! - val(columnIndexByKey).get(b)!)}
                    keyed={key => key}
                  >
                    {key => renderCell(entry, untrack(key))}
                  </For>
                </Piv>
              )}
            </For>
          </Piv>
        </Piv>
      </Piv>
    )
  },
)

/** 公开入口保留记录、字段及实例控制的泛型关系。 */
export const Table: TableComponent = tableComponent as TableComponent
