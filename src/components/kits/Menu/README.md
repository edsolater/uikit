# Menu · 展开操作菜单

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts) · [内部结构](./Architecture.md)

## Command

| 调用或地址 | 作用 |
| --- | --- |
| `runCommand('Menu.open')` | 打开菜单 |
| `runCommand('Menu.close')` | 关闭菜单 |
| `runCommand('Menu.select', ['save'])` | 选择根层项目。传项目 id，缺省使用 label |

通用入口 `Menu.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `label` 必填 | `string` | 入口名称，自定义图标按钮也保留这个名称。 |
| `items` 必填 | `MenuItem[]` | 根菜单的操作顺序。列表为空时按钮禁用。 |
| `renderItem` | `((item: MenuItem) => JSXable)` | 自定义名称区域，图标、提示、箭头和整行交互由菜单保留。 |
| `renderTrigger` | `((context: MenuTriggerContext) => JSX.Element)` | 替换根按钮。 |
| `renderCard` | `((context: MenuCardContext) => JSX.Element)` | 替换各层卡片，可以为子层补充标题。 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

`Menu` 是按钮、卡片、布局组件和 `menu` 插件的典型组合。只需给出入口名称、操作顺序和每项动作，Menu 就能显示按钮、各层卡片、分支箭头和当前项反馈。选择操作会执行命令，关闭后不保留选中值。

```tsx
import { Card, Menu, navigationLink, shortcut, type MenuItem } from '@edsolater/uikit'

const duplicateKey = 'ctrl+alt+j'
const actions: MenuItem[] = [
  { label: '创建副本', shortcut: duplicateKey, onSelect: duplicate },
  {
    label: '分享',
    items: [
      { label: '复制链接', icon: navigationLink, onSelect: copyLink },
      { label: '发送邮件', onSelect: sendEmail },
    ],
  },
  { label: '删除', group: 'manage', disabled: true, onSelect: remove },
]

const view = (
  <Card use={shortcut({ key: duplicateKey, action: duplicate })}>
    <Menu label="更多操作" items={actions} />
  </Card>
)
```

这里的四个函数由业务提供。可以直接在 [组件示例](examples/actions.tsx) 对照默认与定制用法。若工具栏和页尾需要共用同一份菜单，两个入口的位置由页面决定，参见 [直接使用 menu 插件](../../../../docs/reference/Plugin.md#多入口菜单)。

## 名称、动作和身份

- `label` 给入口命名。默认按钮显示这个名字，换成纯图标按钮时仍要让用户能读到它。
- `items` 的排列决定显示和导航顺序。每个 [MenuItem](props.ts) 用 `label` 命名，只能在 `onSelect` 和 `items` 中选一个。前者执行无参数回调，后者展开下一层。
- 同一层内，`id ?? label` 必须唯一。同名操作和名称会变化的操作要提供稳定的 `id`。不同层可以使用相同标识。标识用于追踪动作，和页面节点的 ID 无关。
- 入口列表为空时按钮禁用。分支没有子项时也显示为禁用。设置 `disabled` 后，菜单项仍可被方向键定位，不能执行或展开。

列表会变化时，给 `items` 传入 [Source](../../../foundation/SPEC.md)，一次提交新树。打开菜单后调换顺序或修改名称，当前位置跟随稳定标识。下次激活按最新权限和回调执行。移除当前项时回到本层首项，移除分支时关闭它的子菜单，清空整层时关闭该层。

## 分组与行内提示

- `group` 标明同层中连续的一组操作。相邻组名变化时显示间隙和分隔线。省略组名的相邻项归在一起，隔开的同名组保持原位。组名不显示，分隔不参与导航。
- `icon` 接收 Icon 的图形。只要本层有图标，所有组的名称就从同一列开始。撤去最后一个图标后收回这一列。子菜单独立判断。
- 叶项的 `shortcut` 提示一个组合键。上例显示 Ctrl+Alt+J，`shortcut` 插件让卡片自身聚焦时可以执行 `duplicate`。提示和绑定共用 `duplicateKey`。多个操作可用 `keyboard({ shortcuts })` 统一绑定。菜单本身不会注册这个快捷键。分支在行尾显示箭头。
- 点击图标、提示或行内留白都会激活所属行。组间留白及面板内距不触发命令。进入子菜单时，父项保持高亮。

业务也可以自行组织布局，将 `menu_.trigger` 和 `menu_.body` 分别交给已有入口与正文宿主。正文已经接入浮层。可使用公开的 `formatShortcut` 显示按键，行和分支沿用同一套插件交互。见[多入口示例](../../plugins/kits/menu/examples/shared-actions.tsx)。

## 局部定制

三个渲染函数可以单独使用。只想给一行加提示时，用 `renderItem` 即可。下面的例子还把按钮换成省略号，给子卡片加上所属分支的标题。

```tsx
<Menu
  label="清单操作"
  items={actions}
  renderItem={item => <Text>{item.label}{item.disabled && '（仅创建者可用）'}</Text>}
  renderTrigger={({ triggerProps }) => <Button plain shadowProps={triggerProps}>···</Button>}
  renderCard={({ cardProps, children, parent }) => (
    <Card small solid shadowProps={cardProps}>
      {parent && <Text tone="hint">{parent.label}</Text>}
      {children}
    </Card>
  )}
/>
```

| 调用时机 | 业务能改什么 | 保留的交互 |
| --- | --- | --- |
| `renderItem(item)` 渲染每层的每一项 | 替换名称区域，可补充非交互说明 | 整行仍是一个菜单项，图标列、快捷键提示、箭头、禁用和活动反馈由菜单提供 |
| `renderTrigger({ triggerProps, label })` 渲染根入口 | 修改 Button 外观和内容，可用 `label` 显示名称 | 把 `triggerProps` 交给一个 Button 的 `shadowProps`，保留名称、禁用状态和触发关系 |
| `renderCard({ cardProps, children, parent })` 渲染每层正文 | 修改 Card 外观或补充非交互内容。根层的 `parent` 为 `undefined`，子层收到所属分支 | 一张卡片接收 `cardProps`，其中直接放一次 `children`。标题不参与导航 |

## 键盘和指针

点击按钮、按 Enter、空格或 ↓ 从首项开始，↑ 从末项开始。正文持有焦点，↑ 和 ↓ 循环移动，Home 和 End 前往首尾。移动指针和按键改变同一处高亮。

- 点击、Enter 或空格激活当前项。分支展开子菜单，叶项只执行一次并收起整条菜单。→ 只展开分支。
- 在子层按 ← 或 Esc 回到父层原来的分支。在根层按 Esc 回到入口。取消不执行命令。
- 用 Tab、Shift+Tab 或点击外部控件离开菜单时，焦点可以继续移动。动作打开对话框时，焦点留给新界面。

默认和定制菜单遵守相同的交互约定。实现分工见 [Menu 架构](Architecture.md)，可操作的断言见 [浏览器测试](Component.browser.test.tsx)。
