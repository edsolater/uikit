/** Database 按声明列组织记录，同组表头和数据共享浏览器计算的轨道。 */
import { IdGenerator } from '@edsolater/fnkit'
import { For, Show, stateView, val, type JSX } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit, type KitComponent } from '../../tools/kit'
import { toJSX } from '../../tools/toJSX'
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
    const columns = () => val(props.columns)
    const tracks = stateView(
      () =>
        columns()
          .map(column => {
            const width =
              val(column.$width) ??
              val(val(props.$styleConfig)?.$defaultItemWidth) ??
              'auto'
            return `fit-content(${widths[width].toCSSString()})`
          })
          .join(' ') || 'none',
    )
    const captionId = `uikit-database-caption-${captionIds.genID()}`
    const caption = () => val(props.caption)
    const hasCaption = () => {
      const content = caption()
      return content != null && typeof content !== 'boolean' && content !== ''
    }

    return (
      <Show when={columns().length > 0}>
        <Piv
          shadowProps={props}
          class={name}
          style={{ '--database-columns': tracks }}
          htmlProps={{
            role: 'table',
            'aria-describedby': () => (hasCaption() ? captionId : undefined),
          }}
        >
          <Show when={hasCaption()}>
            <Piv
              id={captionId}
              class="Database-caption"
              htmlProps={{
                // Solid 的角色类型还缺少 WAI-ARIA caption。
                role: 'caption' as JSX.HTMLAttributes<HTMLDivElement>['role'],
              }}
            >
              {toJSX(caption())}
            </Piv>
          </Show>
          <Piv class="Database-row" htmlProps={{ role: 'row' }}>
            <For each={columns()}>
              {column => (
                <Piv class="Database-header" htmlProps={{ role: 'columnheader' }}>
                  {toJSX(val(column.title))}
                </Piv>
              )}
            </For>
          </Piv>
          <For each={val(props.data)}>
            {(row, index) => (
              <Piv class="Database-row" htmlProps={{ role: 'row' }}>
                <For each={columns()}>
                  {column => (
                    <Piv class="Database-cell" htmlProps={{ role: 'cell' }}>
                      {toJSX(column.render(row, index()))}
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
