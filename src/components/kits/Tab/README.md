# Tab · 选择关联面板

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts)

## Command

| 调用或地址 | 作用 |
| --- | --- |
| `runCommand('Tab.select')` | 由必填回调 `onSelect` 登记，直接调用回调 |

通用入口 `Tab.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `selected` 必填 | `boolean` | 当前标签是否选中。 |
| `disabled` | `boolean` | 禁用状态 |
| `panelId` 必填 | `string` | 关联面板的标识。 |
| `onSelect` 必填 | `() => void` | 用户激活标签时通知标签组。 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

[样式内部使用](./styles.ts)的 Token 有 `tabSelected`。

`Tab` 显示一个可选择的面板标签，由 `selected` 表达当前状态。

标签通过 `panelId` 关联面板，通过 `id` 供面板反向引用。默认 Piv 宿主通过 `role="tab"` 表达标签语义。Clickable 处理鼠标、Enter 与空格激活，并把选择交给 `onSelect`。空格按下时阻止页面滚动。`disabled` 声明禁用状态、退出 Tab 键顺序并禁止激活。组内焦点和当前值由 [Tabs](../Tabs/README.md) 管理。

见 [标签切换示例](../Tabs/examples/panel-switching.tsx)。
