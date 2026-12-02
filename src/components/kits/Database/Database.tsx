/**
 * Database 的职责是管理一组记录，决定搜索或筛选后应展示哪些数据。
 *
 * 管理结果可以用不同视图呈现。选用表格时应直接使用 Table，由它安排各列并处理滚动。
 *
 * 当前版本仍用独立的 Grid 按声明列展示传入记录，尚未提供搜索、筛选或接入 Table。
 */
import { IdGenerator, isBoolean } from '@edsolater/fnkit'
import { check, For, Show, source, state, val, type JSX } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { Block } from '../Block/Block'
import { kit, type KitComponent } from '../../tools/kit'
import {
  componentName,
  databasePropDefinition,
  type DatabaseComponent,
  type DatabaseController,
  type DatabaseProps,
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

const databaseComponent: KitComponent<{
  props: DatabaseProps<unknown>
  controller: DatabaseController<unknown>
}> = kit(
  {
    name: componentName,
    componentDescription: '按声明列对齐信息和读数',
    propDefinition: databasePropDefinition,
  },
  (props, { name }) => {
    /** 列宽共同组成的网格轨道。 */
    const tracks = state(() => val(props.columns).map(column => {
      const width = val(column.$width) ?? val(props.$styleConfig?.$defaultItemWidth) ?? 'auto'
      return `fit-content(${widths[width].toCSSString()})`
    }).join(' ') || 'none')
    const captionId = `uikit-database-caption-${captionIds.genID()}`
    /** 说明是否有可呈现内容，结果作为来源交给渲染与原生关联属性。 */
    const hasCaption = check(props.caption, content =>
      content != null && !isBoolean(content) && content !== '',
    )
    const captionDescription = source(hasCaption, visible => visible ? captionId : undefined)

    return (
      <Show when={props.columns.length}>
        <Block
          shadowProps={props}
          class={name}
          style={{ '--database-columns': tracks }}
          htmlProps={{
            role: 'table',
            'aria-describedby': captionDescription,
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
        </Block>
      </Show>
    )
  },
)

export const Database: DatabaseComponent = databaseComponent as DatabaseComponent
