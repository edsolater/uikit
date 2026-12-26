/**
 * 一个按钮打开的多层命令菜单。
 *
 * 根据操作树生成每层卡片，将按钮、分支和叶项接入 menu 插件。
 *
 * 业务提供操作与权限，定制局部内容时仍可用同一套鼠标和键盘操作。
 */
import type { ID } from '@edsolater/fnkit'
import { For, mergeProps, Show, state, val, type JSX, type Source } from '@/foundation'
import { kit } from '../../tools/kit'
import { Piv } from '../../Piv/Piv'
import { menu, type MenuController, type MenuOptions } from '../../plugins/kits/menu/menu'
import type { PluginResult } from '../../plugins/tools/createInactivePlugin'
import { configPlugin } from '../../plugins/tools/configPlugin'
import { Button } from '../Button/Button'
import { Card } from '../Card/Card'
import { Grid } from '../Grid/Grid'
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
 * 打开操作列表，选中叶项后执行对应动作并收起菜单。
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
  (props, { name }) => {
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
        disabled: state(() => !val(items).length),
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
     * 保留整行的交互和分支提示，只将行内内容交给定制函数。
     * @param item - 当前操作
     * @param member_ - 叶项或子层入口的声明
     * @returns 可由本层菜单定位的一行
     * @example
     * renderRow(branch.parent, menu_.trigger) // “分享”分支没有子项时仍显示箭头。
     */
    function renderRow(item: MenuItem, member_: PluginResult<object>) {
      return (
        <Piv use={member_} label={item.label}>
          <Grid $columns="1fr auto" $responsive={false}>
            <Piv>{val(renderItem)?.(item) ?? <Text inline>{item.label}</Text>}</Piv>
            {item.items && <Text inline htmlProps={{ 'aria-hidden': 'true' }}>›</Text>}
          </Grid>
        </Piv>
      )
    }

    /**
     * 将本层操作接入菜单。子层入口同时是上层的分支行。
     * @param actions - 本层的有序操作，撤回上层权限时清空
     * @param branch - 子层所属的分支，省略时创建根菜单
     * @returns 配对的入口和卡片
     * @example
     * const view = renderLevel(items)
     * // items 只有可用的“归档”时，挂载后点击按钮再按 Enter 执行归档。
     */
    function renderLevel(actions: Source<MenuItem[]>, branch?: MenuBranch): JSX.Element {
      /** 展示、导航和命令查找都按本层的稳定标识。 */
      const byId = state(() => new Map(val(actions).map(item => [item.id ?? item.label, item])))
      const options: MenuOptions<ID> = {
        items: state(() => Array.from(val(byId).keys())),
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

      const cardProps = { class: 'Menu-card', use: menu_.body }
      const children = (
        <For each={options.items}>
          {
            // 同一标识重排或改名时，保留行与卡片，字段读取最新的操作。
            id => {
              const item = mergeProps(() => val(byId).get(id)!)
              return (
                <Show when={item.items} fallback={renderRow(item, controller.item(id))}>
                  {renderLevel(state(() => item.disabled ? [] : item.items!), { id, parent: item, owner: controller })}
                </Show>
              )
            }
          }
        </For>
      )
      return (
        <>
          {branch ? renderRow(branch.parent, menu_.trigger) : renderButton(menu_.trigger)}
          {val(renderCard)?.({ cardProps, children, parent: branch?.parent }) ?? (
            <Card small solid shadowProps={cardProps}>{children}</Card>
          )}
        </>
      )
    }

    return renderLevel(items)
  },
)
