/**
 * Menu 是 Button、Card、布局组件和 menu 插件的典型组合。
 *
 * 根据操作树生成每层卡片，将按钮、分支和叶项接入 menu 插件。
 *
 * 自行组织结构时，可直接将 menu 的 trigger 和 body 交给独立宿主，沿用浮层与菜单交互。
 */
import type { ID } from '@edsolater/fnkit'
import { check, createMemo, For, mapArray, mergeProps, Show, state, val, type JSX, type Source } from '@/foundation'
import { kit } from '../../tools/kit'
import { Piv } from '../../Piv/Piv'
import { formatShortcut } from '../../plugins/kits/keyboard/keyboard'
import { menu, type MenuController, type MenuOptions } from '../../plugins/kits/menu/menu'
import type { PluginResult } from '../../plugins/tools/createInactivePlugin'
import { configPlugin } from '../../plugins/tools/configPlugin'
import { Button } from '../Button/Button'
import { Card } from '../Card/Card'
import { Flex } from '../Flex/Flex'
import { Grid } from '../Grid/Grid'
import { Icon } from '../Icon/Icon'
import { Text } from '../Text/Text'
import type { MenuItem, MenuProps } from './Menu.prop'
import './Menu.style'

/** 子菜单把入口登记为上层的一个分支。 */
interface MenuBranch {
  /** 父项在上层的标识。 */
  id: ID
  /** 供子卡片读取的当前父项。 */
  parent: MenuItem
  /** 拥有分支入口的上层菜单。 */
  owner: MenuController<ID>
}

/**
 * 用动作树组合典型命令菜单，自动安排每层的分组、图标、名称和提示。
 * 需要自选入口和浮层正文时，可直接使用 menu 插件和这些基础组件。
 * @example
 * const selected = createState('尚未选择')
 * const view = <Menu label="更多操作" items={[
 *   { label: '创建副本', onSelect: () => selected.set('已创建副本') },
 *   { label: '分享', items: [{ label: '复制链接', onSelect: () => selected.set('已复制链接') }] },
 * ]} />
 * // 挂载后打开菜单，按 ↓、→ 和 Enter，selected 变为“已复制链接”。
 */
export const Menu = kit<MenuProps>(
  { name: 'Menu', componentDescription: '展开操作菜单' },
  // 业务字段由 Menu 消费，其他节点声明交给入口按钮。
  (props, { name, addController }) => {
    const { items, label, renderTrigger, renderCard, renderItem } = props

    /**
     * 根按钮显示入口名称，空菜单不可展开。
     * @param trigger_ - 当前菜单的根入口
     * @returns 默认或定制的触发按钮
     * @example
     * renderButton(menu_.trigger) // label 为“更多操作”时，按钮沿用这个名称。
     */
    function renderButton(trigger_: PluginResult<object>) {
      const triggerProps = {
        shadowProps: props,
        class: name,
        label,
        use: trigger_,
        disabled: check(items, list => !list.length),
      }
      return (
        <>
          {val(renderTrigger)?.({ triggerProps, label: val(label) }) ?? (
            <Button shadowProps={triggerProps}>
              {label} <Text inline htmlProps={{ 'aria-hidden': 'true' }}>▾</Text>
            </Button>
          )}
        </>
      )
    }

    /**
     * 同层名称对齐，定制内容、图标与提示共用一个交互宿主。
     * @param item - 当前操作
     * @param member_ - 叶项或子层入口的声明
     * @param hasIcons - 本层是否需要为图标留出一列
     * @returns 可由本层菜单定位的一行
     * @example
     * renderRow({ label: '分享', items: [] }, menu_.trigger, false) // 空分支仍显示箭头。
     */
    function renderRow(item: MenuItem, member_: PluginResult<object>, hasIcons: Source<boolean>) {
      const hint = state(() => item.shortcut ? formatShortcut(item.shortcut) : undefined)
      const content = <Piv>{val(renderItem)?.(item) ?? <Text inline>{item.label}</Text>}</Piv>
      return (
        <Piv use={member_} label={item.label} htmlProps={{ 'aria-description': hint }}>
          <Grid $columns={val(hasIcons) ? '1.25em 1fr' : '1fr'} $gap="0.5em" $responsive={false}>
            <Show when={hasIcons}>
              <Piv><Show when={item.icon}>{shape => <Icon shape={shape()} />}</Show></Piv>
            </Show>
            {item.items ? (
              <Grid $columns="1fr auto" $gap="0.75em" $responsive={false}>
                {content}
                <Text inline htmlProps={{ 'aria-hidden': 'true' }}>›</Text>
              </Grid>
            ) : (
              <Flex $justify="space-between" $gap="0 0.75em">
                {content}
                <Show when={hint}><Text inline tone="hint">{hint}</Text></Show>
              </Flex>
            )}
          </Grid>
        </Piv>
      )
    }

    /**
     * 将本层操作接入菜单。子层入口同时是上层的分支行。
     * @param actions - 本层的有序操作，撤回上层权限时清空
     * @param branch - 子层所属的分支，省略时创建根菜单
     * @returns 配对的入口声明和卡片。卡片与操作组分开挂载，改组时不移动已展开的浮层。
     * @example
     * const { trigger, card } = renderLevel(items)
     * const view = <>{renderButton(trigger)}{card}</>
     * // items 只有可用的“归档”时，挂载后点击按钮再按 Enter 执行归档。
     */
    function renderLevel(actions: Source<MenuItem[]>, branch?: MenuBranch): {
      trigger: PluginResult<object>
      card: JSX.Element
    } {
      /** 展示、导航和命令查找都按本层的稳定标识。 */
      const byId = state(() => new Map(val(actions).map(item => [item.id ?? item.label, item])))
      const ids = state(() => Array.from(val(byId).keys()))
      const options: MenuOptions<ID> = {
        items: ids,
        // 禁用的分支和空分支都不能展开。
        isDisabled(id) {
          const item = val(byId).get(id)
          return !!item?.disabled || item?.items?.length === 0
        },
        onSelect: id => val(byId).get(id)?.onSelect?.(),
      }
      const { plugins: menu_, controller } = branch
        ? configPlugin(branch.owner.submenu<ID>, { ...options, id: branch.id })
        : configPlugin(menu<ID>, options)

      if (!branch) {
        const { open, close, select } = controller
        addController({ open, close, select })
      }
      const hasIcons = check(actions, list => list.some(item => item.icon))
      const rows = mapArray(
        ids.accessor,
        // 按标识保留行和子层，分组只决定它们的显示位置。
        id => {
          const item = mergeProps(() => val(byId).get(id)!)
          const isBranch = createMemo(() => !!item.items)
          const readChildItems = () => item.disabled ? [] : item.items!
          const child = createMemo(
            // 只在叶项与分支互换时重建子层，撤销权限时清空该层。
            () => isBranch()
              ? renderLevel(state(readChildItems), { id, parent: item, owner: controller })
              : undefined,
          )
          const row = <>{renderRow(item, child()?.trigger ?? controller.item(id), hasIcons)}</>
          return { row, child }
        },
      )
      const groups = state(
        // 只比较相邻项，隔开后同名的组仍按原顺序分别显示。
        () => {
          const list: JSX.Element[][] = []
          const items = val(actions)
          for (const [index, entry] of rows().entries()) {
            if (!index || items[index].group !== items[index - 1].group) list.push([])
            list.at(-1)!.push(entry.row)
          }
          return list
        },
      )
      const children = (
        <>
          <Flex $col $gap="0.75em" $rowRule="1px solid color-mix(in oklab, currentColor 18%, transparent)">
            <For each={groups} keyed={false}>
              {group => <Flex $col $gap="0">{group()}</Flex>}
            </For>
          </Flex>
          {rows().map(entry => entry.child()?.card)}
        </>
      )
      const cardProps = { class: 'Menu-card', use: menu_.body }
      const card = (
        <>
          {val(renderCard)?.({ cardProps, children, parent: branch?.parent }) ?? (
            <Card small solid shadowProps={cardProps}>{children}</Card>
          )}
        </>
      )
      return { trigger: menu_.trigger, card }
    }

    const root = renderLevel(items)
    return <>{renderButton(root.trigger)}{root.card}</>
  },
)
