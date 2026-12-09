/**
 * Database 的职责是管理一组记录，决定搜索或筛选后应展示哪些数据。
 *
 * 管理结果可以用不同视图呈现。选用表格时应直接使用 Table，由它安排各列并处理滚动。
 *
 * 当前版本仍用独立的 Grid 按声明列展示传入记录，尚未提供搜索、筛选或接入 Table。
 */
import { IdGenerator, isBoolean } from '@edsolater/fnkit'
import { check, For, Show, val, type JSX, type Source } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import {
  componentName,
  databasePropDefinition,
  type DatabaseColumn,
  type DatabaseComponent,
  type DatabaseController,
  type DatabaseProps,
  type DatabaseWidth,
} from './Database.prop'
import {
  databaseAutoWidth,
  databaseCompactWidth,
  databaseWideWidth,
} from './Database.style'

const captionIds = new IdGenerator('uikit-database-caption')
const widths = {
  auto: databaseAutoWidth,
  compact: databaseCompactWidth,
  wide: databaseWideWidth,
}

const databaseComponent = kit<DatabaseProps<unknown>, DatabaseController<unknown>, typeof databasePropDefinition>(
  {
    name: componentName,
    componentDescription: '按声明列对齐信息和读数',
    propDefinition: databasePropDefinition,
  },
  (props, { name }) => {
    const captionId = `uikit-database-caption-${captionIds.genID()}`
    /** 说明是否有可呈现内容，结果作为来源交给渲染与原生关联属性。 */
    const hasCaption = check(props.caption, content =>
      content != null && !isBoolean(content) && content !== '',
    )

    return (
      <Show when={props.columns.length}>
        <Piv
          shadowProps={props}
          class={name}
          style={{
            '--database-columns': formatColumnTracks(val(props.columns), props.$styleConfig?.$defaultItemWidth),
          }}
          htmlProps={{
            role: 'table',
            'aria-describedby': val(hasCaption) ? captionId : false,
          }}
        >
          <Show when={hasCaption}>
            <Piv
              id={captionId}
              class="Database-caption"
              htmlProps={{
                // Solid 的角色类型还缺少 WAI-ARIA caption。
                role: 'caption' as JSX.HTMLAttributes<HTMLDivElement>['role'],
              }}
            >
              {props.caption}
            </Piv>
          </Show>
          <Piv class="Database-row" htmlProps={{ role: 'row' }}>
            <For each={props.columns}>
              {column => (
                <Piv class="Database-header" htmlProps={{ role: 'columnheader' }}>
                  {column.title}
                </Piv>
              )}
            </For>
          </Piv>
          <For each={props.data}>
            {(row, index) => (
              <Piv class="Database-row" htmlProps={{ role: 'row' }}>
                <For each={props.columns}>
                  {column => (
                    <Piv class="Database-cell" htmlProps={{ role: 'cell' }}>
                      {column.render(row, index())}
                    </Piv>
                  )}
                </For>
              </Piv>
            )}
          </For>
        </Piv>
      </Show>
    )
  },
)

export const Database: DatabaseComponent = databaseComponent as DatabaseComponent

/** 优先按各列宽度生成网格轨道，未指定的列才读取默认宽度。 */
function formatColumnTracks(columns: readonly DatabaseColumn<unknown>[], defaultWidth: Source<DatabaseWidth | undefined>) {
  return columns.map(column => {
    const width = val(column.$width) ?? val(defaultWidth) ?? 'auto'
    return `fit-content(${widths[width].toCSSString()})`
  }).join(' ') || 'none'
}
