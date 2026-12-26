/**
 * 旅行清单的多入口菜单示例。
 *
 * 工具栏和页尾共用一份菜单，选中操作后在页尾显示名称。
 *
 * 逐层按 Esc 或直接点击备注框，可以对比两种退出方式下的焦点去向。
 */
import {
  Button,
  Card,
  Field,
  Flex,
  For,
  Grid,
  Heading,
  Icon,
  Input,
  Piv,
  Text,
  configPlugin,
  createState,
  formatShortcut,
  kit,
  type KitProps,
  menu,
  navigationLink,
  settings,
  shortcut,
} from '@/index'

/** 清单操作，按菜单中的顺序排列。 */
const groups = [['创建副本', '分享'], ['清单设置', '删除']]

/** 「分享」子菜单中的操作。 */
const shareActions = ['复制链接', '发送邮件']

/**
 * 从工具栏或页尾打开清单菜单，试用分享子菜单和禁用项。
 * @example
 * const view = <SharedActionsExample />
 * // 挂载后点击「页尾操作」，再依次点击「分享」「复制链接」，最近选择变为「复制链接」。
 */
export const SharedActionsExample = kit<KitProps>(
  {
    name: 'SharedActionsExample',
    componentDescription: '从两个位置打开同一份清单菜单',
  },
  // 两层菜单都只记录选择，方便试用各项操作。
  () => {
    /** 最近选中的操作，取消菜单时保留。 */
    const lastAction = createState('尚未选择')
    const duplicateKey = 'ctrl+alt+j'
    const hint = formatShortcut(duplicateKey)
    const duplicate = () => { lastAction.set('创建副本') }

    /** 两个入口共用的清单菜单。 */
    const { plugins: menu_, controller } = configPlugin(menu<string>, {
      items: groups.flat(),
      isDisabled: id => id === '删除',
      onSelect: lastAction.set,
    })

    /** 「分享」项同时是子菜单的入口。 */
    const { plugins: share_, controller: shareController } = configPlugin(controller.submenu<string>, {
      id: '分享',
      items: shareActions,
      onSelect: lastAction.set,
    })

    return (
      <Card class="example-card" use={shortcut({ key: duplicateKey, action: duplicate })}>
        <Flex $col>
          <Heading>多入口菜单</Heading>
          <Text>任选一个按钮打开菜单。按 ↓ 选中「分享」，按 → 展开，按 Esc 逐级返回。</Text>
          <Flex>
            <Flex $grow $col $gap="compact">
              <Text strong>海岛旅行清单</Text>
              <Text tone="hint">你可以分享这份清单，只有创建者可以删除。</Text>
            </Flex>
            <Button use={menu_.trigger}>工具栏操作</Button>
          </Flex>
          <Field label="备注">
            <Input htmlProps={{ placeholder: '菜单打开时，点击这里直接输入' }} />
          </Field>
          <Flex>
            <Button use={menu_.trigger}>页尾操作</Button>
            <Text htmlProps={{ 'aria-live': 'polite' }}>
              最近选择　<Text strong>{lastAction}</Text>
            </Text>
          </Flex>
        </Flex>
        <Card small solid use={menu_.body}>
          <Flex $col $gap="0.75em" $rowRule="1px solid color-mix(in oklab, currentColor 18%, transparent)">
            <For each={groups}>
              {group => (
                <Flex $col $gap="0">
                  <For each={group}>
                    {id => (
                      <Piv
                        use={id === '分享' ? share_.trigger : controller.item(id)}
                        label={id}
                        htmlProps={{ 'aria-description': id === '创建副本' ? hint : undefined }}
                      >
                        <Grid $columns="1.25em 1fr" $gap="0.5em" $responsive={false}>
                          <Piv>{id === '清单设置' && <Icon shape={settings} />}</Piv>
                          <Flex $justify="space-between" $gap="0 0.75em">
                            <Text inline>{id}</Text>
                            {id === '创建副本' && <Text inline tone="hint">{hint}</Text>}
                            {id === '分享' && <Text inline htmlProps={{ 'aria-hidden': 'true' }}>›</Text>}
                          </Flex>
                        </Grid>
                      </Piv>
                    )}
                  </For>
                </Flex>
              )}
            </For>
          </Flex>
        </Card>
        <Card small solid use={share_.body}>
          <For each={shareActions}>
            {id => (
              <Piv use={shareController.item(id)}>
                <Grid $columns="1.25em 1fr" $gap="0.5em" $responsive={false}>
                  <Piv>{id === '复制链接' && <Icon shape={navigationLink} />}</Piv>
                  <Text inline>{id}</Text>
                </Grid>
              </Piv>
            )}
          </For>
        </Card>
      </Card>
    )
  },
)
