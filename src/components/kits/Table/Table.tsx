/**
 * Table 按行列坐标渲染表格。
 *
 * 根据 StableCell 的尺寸组织 Grid 布局和无障碍行列，处理表格的列宽与滚动。
 *
 * 启用二维虚拟渲染时，浏览器滚动已有内容，Table 待滚动结束后优先交付当前可见行列。
 */
import { createState, onCleanup, state, For, val, untrack, Show } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import { parseStyleConfigProps } from '../../tools/parseStyleConfigProps'
import { componentName, type TableSettings, type TableProps } from './Table.prop'
import { createColumnLayout, createGridStyle } from './column-layout'
import { createCoordinates } from './coordinates'
import { createGeometry, createSizeScope, retainMeasurements } from './geometry'
import { createMounts } from './mounts'
import { renderHeader, renderRow } from './renderer'
import { createScrollEvents, preserveScrollAnchor } from './scroll'
import { createViewport, observeLayout } from './viewport'
import { planWindow, syncMounts } from './virtual-window'
import { createWorkScheduler, type WindowWork } from './work-scheduler'

/** 配置可以整体替换。每次按 Kit 规则归并本次声明，保持交给 Table 的属性名稳定。 */
export function settingsToProps(settings: TableSettings = {}) {
  const { virtual, $styleConfig } = parseStyleConfigProps(settings)
  return { virtual, $styleConfig }
}

/**
 * 以同一条尺寸、身份和发布链维护普通及虚拟模式。
 */
export const Table = kit<TableProps>(
  {
    name: componentName,
    componentDescription: '按坐标呈现二维表格',
    readonlyProps: [
      'rowKey', 'rowIdentity', 'columnKey', 'renderHeader', 'renderCell',
      'cellTitle', 'cellIntensity', 'cellAriaLabel', 'onCellSelect',
    ],
  },
  (props, { name }) => {
    const root = createState<HTMLElement | undefined>(undefined, { ownedWrite: true })
    const viewport = createViewport()
    // 调度器在挂载后按需读取最新视口。
    const windowWork: WindowWork = createWorkScheduler(
      () => val(props.virtual) ? planWindow(coords, mounts, measurements.geometry, viewport, windowWork) : [],
      () => !!val(props.virtual),
    )
    onCleanup(() => windowWork.dispose())
    const rootView = windowWork.publication(() => 0)
    const coords = createCoordinates(props, rootView)
    const { rowKeys, columnKeys, rowIndexByKey, columnIndexByKey } = coords
    const layout = createColumnLayout(props, columnKeys, rootView)
    const measurements = createGeometry(coords, layout, windowWork)
    const { memory, geometry } = measurements
    const mounts = createMounts({
      rowOrder: rowIndexByKey,
      columnKeys,
      columnOrder: columnIndexByKey,
      root,
    })
    const { gridColumns, $gridStyle } = createGridStyle(props, rowKeys, layout, geometry)
    const { $viewportWidth, requestRead } = observeLayout(root, viewport, layout, measurements, gridColumns, windowWork)
    const scope = createSizeScope(props, layout.$styleConfig, $viewportWidth)
    const events = createScrollEvents(props, viewport, windowWork, memory, requestRead)

    retainMeasurements(coords, scope, memory, windowWork)
    preserveScrollAnchor(root, viewport, coords, geometry, layout.$styleConfig, windowWork)
    syncMounts(props, coords, mounts, windowWork)

    /** 同列所有记录共用选择资格；列或回调变更时只重建一次成员集合。 */
    const selectableColumns = state(rootView(() => new Set(val(props.onCellSelect) ? val(props.selectableColumns) : undefined)))
    const cells = { props, coords, layout, memory, scope, selectableColumns }

    return (
      <Piv
        shadowProps={[props, layout.rootStyle]}
        class={name}
        domRef={element => {
          root.set(element)
        }}
        on={events}
      >
        <Piv
          class="Table-grid"
          shadowProps={$gridStyle}
          htmlProps={{
            'role': 'table',
            'aria-rowcount': val(rowKeys.length) + (val(props.renderHeader) ? 1 : 0),
            'aria-colcount': columnKeys.length,
          }}
        >
          <Show when={!!val(props.renderHeader)}>
            <Piv class="Table-header" htmlProps={{ 'role': 'row', 'aria-rowindex': 1 }}>
              <For each={mounts.readHeaderKeys()} keyed={key => key}>
                {key => renderHeader(cells, untrack(key), windowWork)}
              </For>
            </Piv>
          </Show>
          <Piv class="Table-body" htmlProps={{ role: 'rowgroup' }}>
            <For each={mounts.readRows()}>
              {entry => renderRow(cells, entry, windowWork, viewport)}
            </For>
          </Piv>
        </Piv>
      </Piv>
    )
  },
)
