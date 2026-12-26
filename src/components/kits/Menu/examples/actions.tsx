/**
 * 旅行清单的默认菜单与局部定制示例。
 *
 * 两个菜单使用同一组操作，选中后只显示操作名称。
 *
 * 对照两种入口，能看到替换按钮、行内容和子菜单标题后仍可用同样的按键操作。
 */
import {
  Button,
  Card,
  Flex,
  Grid,
  Heading,
  Menu,
  Text,
  createState,
  kit,
  navigationLink,
  settings,
  shortcut,
  type KitProps,
  type MenuItem,
} from '@/index'

/**
 * 并排试用旅行清单的默认菜单和省略号菜单。
 * @example
 * const view = <ListActionsExample />
 * // 挂载后点击「更多操作」，再选「分享」和「复制链接」，最近选择变为「复制链接」。
 */
export const ListActionsExample = kit<KitProps>(
  {
    name: 'ListActionsExample',
    componentDescription: '对比旅行清单的默认菜单和局部定制菜单',
  },
  // 默认菜单只接收名称和操作，另一份菜单单独定制三个位置。
  () => {
    /** 最近一次选择，取消菜单时保留。 */
    const lastAction = createState('尚未选择')
    const duplicateKey = 'ctrl+alt+j'
    /** 点选和清单自身的快捷键执行同一个动作。 */
    const duplicate = () => { lastAction.set('创建副本') }

    /** 两个菜单共用清单操作，当前用户没有删除权限。 */
    const actions: MenuItem[] = [
      { label: '创建副本', shortcut: duplicateKey, onSelect: duplicate },
      {
        label: '分享',
        items: [
          { label: '复制链接', icon: navigationLink, onSelect: () => lastAction.set('复制链接') },
          { label: '发送邮件', onSelect: () => lastAction.set('发送邮件') },
        ],
      },
      { label: '清单设置', group: 'manage', icon: settings, onSelect: () => lastAction.set('清单设置') },
      { label: '删除', group: 'manage', disabled: true, onSelect: () => lastAction.set('删除') },
    ]

    return (
      <Card class="example-card" use={shortcut({ key: duplicateKey, action: duplicate })}>
        <Flex $col>
          <Heading>海岛旅行清单</Heading>
          <Text>打开任一菜单，按 ↓ 选中「分享」，按 → 展开，按 Esc 逐级返回。</Text>
          <Text>点击清单空白处聚焦卡片，按 Ctrl+Alt+J 创建副本。</Text>
          <Grid $columns={2} $fill>
            <Card small>
              <Flex>
                <Flex $grow $col $gap="compact">
                  <Text strong>默认菜单</Text>
                  <Text tone="hint">只提供名称和操作列表</Text>
                </Flex>
                <Menu label="更多操作" items={actions} />
              </Flex>
            </Card>
            <Card small>
              <Flex>
                <Flex $grow $col $gap="compact">
                  <Text strong>局部定制</Text>
                  <Text tone="hint">省略号入口、权限提示和子菜单标题</Text>
                </Flex>
                <Menu
                  label="清单操作"
                  items={actions}
                  renderTrigger={
                    // 只显示省略号，保留按钮的可访问名称。
                    ({ triggerProps }) => <Button plain shadowProps={triggerProps}>···</Button>
                  }
                  renderItem={
                    // 在禁用项旁说明需要的权限。
                    item => (
                      <Flex $gap="compact">
                        <Text>{item.label}</Text>
                        {item.disabled && <Text tone="hint">仅创建者可用</Text>}
                      </Flex>
                    )
                  }
                  renderCard={
                    // 子菜单用所属分支的名称作标题。
                    ({ cardProps, children, parent }) => (
                      <Card small solid shadowProps={cardProps}>
                        {parent && <Text tone="hint">{parent.label}</Text>}
                        {children}
                      </Card>
                    )
                  }
                />
              </Flex>
            </Card>
          </Grid>
          <Text htmlProps={{ 'aria-live': 'polite' }}>
            最近选择　<Text strong>{lastAction}</Text>
          </Text>
        </Flex>
      </Card>
    )
  },
)
