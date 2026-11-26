/**
 * Table 是记录的二维表格布局组件。
 *
 * 消费 StableCell 尺寸，组织 Grid、无障碍行列和有界渲染窗口。
 *
 * 浏览器移动已有内容，边界压力或空闲时间只补当前缺少的内容。
 */
/**
 * TODO：大数据滚动已改善，但整帧 ≤8ms 目标仍未满足，真实 120Hz 效果仍待验证。
 * 示例入口：/examples/table，保留 1000 行 × 100 个指标列。
 */
import { createEffect, createState, onCleanup, state, For, val, untrack, omitProps, type State, type Val, type Source } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit, type KitComponent, type KitProps, type KitController } from '../../tools/kit'
import { bindStyleConfig } from '../../tools/styleConfig'
import { clickable } from '../../plugins/kits/clickable/clickable'
import { toJSX, type JSXable } from '../../tools/toJSX'
import {
  tablePropDefinition,
  componentName,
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
import { StableCell } from '../StableCell/StableCell'
import { stableCellPropDefinition, type StableCellProps } from '../StableCell/StableCell.prop'
import { createStableCellMemory } from '../StableCell/stableCellMemory'

/** 内部记录视图，公开泛型入口仍保留字段关系。 */
type TableDataRow = Record<PropertyKey, unknown>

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
  columns: State<PropertyKey[]>
  /** 已准备列的同步成员索引，不依赖框架提交时机。 */
  prepared: Set<PropertyKey>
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
  props: TableProps<TableDataRow, PropertyKey>
  controller: TableController<TableDataRow, PropertyKey>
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
    /** 显式 CSS 宽度约束的浏览器解析结果，不是自然尺寸或估计。 */
    const $allocatedWidths = createState<number[]>([], { ownedWrite: true })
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
    const columnKeys = state((): PropertyKey[] => val(props.keys) ?? Object.keys(val(props.data)[0] ?? {}))
    /**
     * 带类型编码的完整尺寸身份。
     */
    const columnIds = state(() => val(columnKeys).map(key => JSON.stringify([typeof key, key])))
    /**
     * 完整行身份。
     */
    const rowKeys = state(() => val(props.data).map(rowKey))
    /**
     * 当前记录的绝对索引。
     */
    const rowIndexByKey = state(() => new Map(val(rowKeys).map((key, index) => [key, index])))
    /** 当前列的绝对索引。 */
    const columnIndexByKey = state(
      () => new Map<PropertyKey, number>(val(columnKeys).map((key, index) => [key, index] as const)),
    )
    /** 保持既有持久键与布局条件。 */
    const scope = createState(
      () => {
        /** 当前共享密度配置。 */
        const $styleConfig = val(props.$styleConfig)
        /** 已有记忆格式中的作用域公共部分。 */
        const parts = [
          props.virtual?.key ?? localKey,
          Math.floor(val($viewportWidth) / 32),
          $styleConfig?.$compact,
          $styleConfig?.$cellPadding,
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
        /** 本次分配规则只读取一次业务配置，避免逐列重复 Source 解析。 */
        const $styleConfig = val(props.$styleConfig)
        /** 当前完整列身份。 */
        const keys = val(columnKeys)
        /** 已解析的显式 CSS 轨道。 */
        const $currentTrackWidths = val($allocatedWidths)
        /** 尺寸能力提供已测或估计的完整结果。 */
        const $layoutSizes = memory.read(val(columnIds), val(rowKeys), {
          groups: keys.map((_, index) => (index === 0 ? 'first-column' : 'data-column')),
          allocateWidths: $estimatedWidths => {
            /** 明确固定的列不参与剩余空间分配。 */
            const $fixedColumns = keys.map(key => val(val($styleConfig?.$columnWidths)?.[key]) !== undefined)
            /** 先满足显式 CSS 和最小宽度。 */
            const $constrainedWidths = $estimatedWidths.map(($estimatedWidth, index) =>
              $fixedColumns[index]
                ? ($currentTrackWidths[index] ?? $estimatedWidth)
                : Math.max($estimatedWidth, val(val($styleConfig?.$columnMinWidths)?.[keys[index]]) ?? 0),
            )
            /** 只把剩余空间分给自动列；宽表不收缩自然内容。 */
            const $flexibleColumnCount = $fixedColumns.filter(value => !value).length
            const $extraWidth = $flexibleColumnCount
              ? Math.max(0, val($viewportWidth) - $constrainedWidths.reduce(($total, $width) => $total + $width, 0)) /
                $flexibleColumnCount
              : 0
            return $constrainedWidths.map(($width, index) => $width + ($fixedColumns[index] ? 0 : $extraWidth))
          },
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
    const liveRows = state(() => val(mountedRows).filter(entry => val(rowIndexByKey).has(entry.key)))
    /** 当前挂载表头。 */
    const mountedHeaders = createState<PropertyKey[]>([], {
      ownedWrite: true,
      equals: (before, next) => before.length === next.length && before.every((key, index) => key === next[index]),
    })
    /**
     * 数据定义退出的列立即退出视图，不等待离屏回收去释放已失效的列作用域。
     */
    const liveHeaders = state(() => val(mountedHeaders).filter(key => val(columnIndexByKey).has(key)))
    /** 已准备表头的同步成员索引。 */
    const preparedHeaders = new Set<PropertyKey>()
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
    let published: { geometry: Val<typeof geometry>; rows: string[]; columns: PropertyKey[] } | undefined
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
        if (!props.virtual) {
          target = { rowStart: 0, rowEnd: val(props.data).length, columnStart: 0, columnEnd: keys.length - 1 }
          return
        }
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
     * 发布一个真实内容创建单元；返回是否仍有缺失。
     */
    const buildOne = () =>
      untrack(() => {
        /** 最新目标列。 */
        const keys = wantedColumns()
        for (const key of keys)
          if (!preparedHeaders.has(key)) {
            preparedHeaders.add(key)
            mountedHeaders.set(current =>
              [...current, key].sort((a, b) => val(columnIndexByKey).get(a)! - val(columnIndexByKey).get(b)!),
            )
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
            entry = {
              key,
              columns: createState<PropertyKey[]>([], {
                ownedWrite: true,
                equals: (before, next) =>
                  before.length === next.length && before.every((key, index) => key === next[index]),
              }),
              prepared: new Set(),
              record: createState(val(props.data)[index], { ownedWrite: true }),
              index: createState(index, { ownedWrite: true }),
            }
            entries.set(key, entry)
            mountedRows.set(current =>
              [...current, entry!].sort((a, b) => val(rowIndexByKey).get(a.key)! - val(rowIndexByKey).get(b.key)!),
            )
          }
          for (const column of keys)
            if (!entry.prepared.has(column)) {
              entry.prepared.add(column)
              entry.columns.set(current =>
                [...current, column].sort((a, b) => val(columnIndexByKey).get(a)! - val(columnIndexByKey).get(b)!),
              )
              return true
            }
        }
        return false
      })

    /**
     * 普通模式按完整数据协调行列；虚拟模式的回收另走分片。
     */
    const reconcileOrdinary = () =>
      untrack(() => {
        /** 最新有效列。 */
        const keys = new Set(wantedColumns())
        for (const key of preparedHeaders) if (!keys.has(key)) preparedHeaders.delete(key)
        mountedHeaders.set(current =>
          current
            .filter(key => keys.has(key))
            .sort((a, b) => val(columnIndexByKey).get(a)! - val(columnIndexByKey).get(b)!),
        )
        /** 最新有效行身份。 */
        const ids = new Set(val(rowKeys).slice(target.rowStart, target.rowEnd))
        mountedRows.set(current =>
          current
            .filter(entry => {
              if (ids.has(entry.key)) {
                for (const key of entry.prepared) if (!keys.has(key)) entry.prepared.delete(key)
                entry.columns.set(columns =>
                  columns
                    .filter(key => keys.has(key))
                    .sort((a, b) => val(columnIndexByKey).get(a)! - val(columnIndexByKey).get(b)!),
                )
                return true
              }
              entries.delete(entry.key)
              return false
            })
            .sort((a, b) => val(rowIndexByKey).get(a.key)! - val(rowIndexByKey).get(b.key)!),
        )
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
      if (active && !idle) idle = requestIdleCallback(fillIdle)
    }

    /**
     * 边界压力独立于 idle 推进；每个任务只建一格。
     */
    const queueBuild = () => {
      if (!active || queued) return
      queued = true
      void taskScheduler
        .postTask(
          () => {
            queued = false
            if (!active) return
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
        [val(rowKeys), val(columnIds), val(props.data), val(scope), val(rowIndexByKey), val(columnIndexByKey)] as const,
      ([rows, columns, records, layoutScope, rowOrder, columnOrder]) => {
        memory.use(layoutScope)
        mountedHeaders.set(current => [...current].sort((a, b) => columnOrder.get(a)! - columnOrder.get(b)!))
        mountedRows.set(current =>
          [...current].sort((a, b) => (rowOrder.get(a.key) ?? Infinity) - (rowOrder.get(b.key) ?? Infinity)),
        )
        for (const entry of entries.values())
          entry.columns.set(current => [...current].sort((a, b) => columnOrder.get(a)! - columnOrder.get(b)!))
        for (const [index, key] of rows.entries()) {
          /** 当前仍存活的挂载条目更新完整记录。 */
          const entry = entries.get(key)
          if (entry) {
            entry.record.set(records[index])
            entry.index.set(index)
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
      () => [val(root), val(geometry), val(rowKeys), val(columnKeys), val(props.$styleConfig)] as const,
      ([element, next, rows, columns, $styleConfig]) => {
        if (!element) return
        // 几何可能在滚动事件的延迟处理前发布，锚点必须使用浏览器当前的位置。
        top = element.scrollTop
        left = element.scrollLeft
        /** 阅读锚点在旧几何中的绝对身份与偏移。 */
        if (published) {
          /** 旧行轴中的可见锚。 */
          const rowIndex = published.geometry.rows.findIndexAt(top)
          /** 旧列轴中的可见锚。 */
          const columnIndex = published.geometry.columns.findIndexAt(left + firstWidth)
          /** 同一原始行的新位置。 */
          const nextRow = rows.indexOf(published.rows[rowIndex])
          /** 同一原始列的新位置。 */
          const nextColumn = columns.indexOf(published.columns[columnIndex])
          if (nextRow >= 0)
            element.scrollTop = next.rows.offsets[nextRow] + top - published.geometry.rows.offsets[rowIndex]
          else element.scrollTop = Math.min(top, Math.max(0, next.rows.offsets[rows.length] - height))
          if (left > 0 && nextColumn >= 0)
            element.scrollLeft =
              next.columns.offsets[nextColumn] + left - published.geometry.columns.offsets[columnIndex]
          else if (nextColumn < 0)
            element.scrollLeft = Math.min(left, Math.max(0, next.columns.offsets[columns.length] - width - firstWidth))
          top = element.scrollTop
          left = element.scrollLeft
        }
        published = { geometry: next, rows, columns }
        /** 固定区域遮挡及视口仅在几何发布时读取。 */
        headerHeight = element.querySelector<HTMLElement>('.Table-header-cell')?.offsetHeight ?? 0
        firstWidth = $styleConfig?.$stickyFirstColumn ? (next.widths[0] ?? 0) : 0
        width = Math.max(0, element.clientWidth - firstWidth)
        height = Math.max(0, element.clientHeight - ($styleConfig?.$stickyHeader ? headerHeight : 0))
        requestIdle()
      },
    )
    createEffect(root, element => {
      if (!element) return
      /** 合并宿主与 Grid 尺寸通知的待发布帧。 */
      let resizeFrame = 0
      /**
       * 宿主大小变化单独更新布局条件。
       */
      const observer = new ResizeObserver(() => {
        if (resizeFrame) return
        // 下一帧再发布布局，避免同轮状态更新使被观察 Grid 重排并引发观察循环。
        resizeFrame = requestAnimationFrame(() => {
          resizeFrame = 0
          /** 观察自然内容动画时，宿主未变就不重新进入布局作用域。 */
          $viewportWidth.set(element.clientWidth)
          /** 浏览器已解析的实际 Grid 轨道，包括 rem、calc 等约束。 */
          const $columnTracks = getComputedStyle(element.querySelector('.Table-grid')!)
            .gridTemplateColumns.split(' ')
            .map(Number.parseFloat)
          $allocatedWidths.set(current =>
            current.length === $columnTracks.length && current.every((size, index) => size === $columnTracks[index])
              ? current
              : $columnTracks,
          )
          width = Math.max(0, element.clientWidth - firstWidth)
          height = Math.max(0, element.clientHeight - headerHeight)
          requestIdle()
        })
      })
      observer.observe(element)
      observer.observe(element.querySelector('.Table-grid')!)
      return () => {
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
      $styleConfig: state(() => {
        /** 当前消费的完整尺寸。 */
        const $gridSizes = val(geometry)
        /** 当前各列显式约束。 */
        const $styleConfig = val(props.$styleConfig)
        return {
          $columns: val($styleConfig?.$tableColumns) ?? val(columnKeys)
            .map(
              (key, index) =>
                val(val($styleConfig?.$columnWidths)?.[key]) ??
                (props.virtual
                  ? String($gridSizes.widths[index]) + 'px'
                  : 'minmax(' + String(val(val($styleConfig?.$columnMinWidths)?.[key]) ?? 0) + 'px,auto)'),
            )
            .join(' '),
          $rows: val($styleConfig?.$tableRows) ??
            'auto ' +
            (props.virtual
              ? $gridSizes.heights.map($rowHeight => String($rowHeight) + 'px').join(' ')
              : 'repeat(' + val(props.data).length + ',auto)'),
        }
      }),
    })

    /**
     * 将行列及业务强度交给所属格，显式的格配置覆盖自动贡献。
     */
    const $cellConfig = (key: PropertyKey, index: () => number, $intensity?: () => number | null | undefined) =>
      state(() => ({
        $column: val(columnIndexByKey).get(key)! + 1,
        $row: index() + 2,
        $width: val(val(val(props.$styleConfig)?.$columnWidths)?.[key]),
        $minWidth: val(val(val(props.$styleConfig)?.$columnMinWidths)?.[key]),
        $intensity: $intensity?.(),
        ...val(index() === -1 ? val(props.$styleConfig)?.$headerStyleConfig : val(props.$styleConfig)?.$cellStyleConfig),
      }))

    /**
     * 构造一个表头，尺寸交给同一 StableCell 控制器。
     */
    const renderHeader = (key: PropertyKey) => (
      <TableHeader
        memory={memory}
        scope={scope}
        identity={{ widthKey: JSON.stringify([typeof key, key]), source: JSON.stringify(['header']) }}
        class="Table-header-cell"
        $styleConfig={$cellConfig(key, () => -1)}
        htmlProps={{ 'aria-colindex': state(() => val(columnIndexByKey).get(key)! + 1) }}
      >
        {toJSX((props.renderParts?.tableHead?.[key] as ((key: PropertyKey) => JSXable) | undefined)?.(key) ?? key)}
      </TableHeader>
    )

    /**
     * 原始记录及绝对索引始终从完整数据取得，不绑定窗口位置。
     */
    const renderCell = (entry: MountedRow, key: PropertyKey) => {
      /**
       * 当前记录的完整索引。
       */
      const index = () => val(entry.index)
      /**
       * 原始完整记录。
       */
      const row = () => val(entry.record)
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
          onSelect={() => props.onCellSelect?.({ row: row(), rowIndex: index(), columnKey: key })}
          $styleConfig={$cellConfig(key, index, () => props.cellIntensity?.[key]?.(row(), index()))}
          htmlProps={{
            'aria-colindex': state(() => val(columnIndexByKey).get(key)! + 1),
            'attr:title': state(() => props.cellTitle?.[key]?.(row(), index())),
            'data-intensity': state(() => !!props.cellIntensity?.[key]),
            'attr:aria-label': state(() =>
              val(selectable) ? props.cellAriaLabel?.[key]?.(row(), index()) : undefined,
            ),
            'attr:aria-current': state(() =>
              val(selectable)
                ? String(val(props.cellSelection)?.rowIndex === index() && val(props.cellSelection)?.columnKey === key)
                : undefined,
            ),
          }}
        >
          {toJSX(
            (
              props.renderParts?.tableCell?.[key] as
                ((value: unknown, key: PropertyKey, row: TableDataRow, index: number) => JSXable) | undefined
            )?.(row()[key], key, row(), index()) ?? (row()[key] as JSXable),
          )}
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
          updateTarget()
          while (buildOne()) {}
          reconcileOrdinary()
          publishCoverage()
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
            'aria-rowcount': state(() => val(props.data).length + 1),
            'aria-colcount': state(() => val(columnKeys).length),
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
                    'aria-rowindex': state(() => val(entry.index) + 2),
                  }}
                >
                  <For
                    each={state(() => val(entry.columns).filter(key => val(columnIndexByKey).has(key)))}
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
