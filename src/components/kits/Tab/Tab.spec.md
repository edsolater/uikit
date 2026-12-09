# Tab

`Tab` 显示一个可选择的面板标签，由 `selected` 表达当前状态。

标签通过 `panelId` 关联面板，通过 `id` 供面板反向引用。原生按钮和 Clickable 接管鼠标、Enter 与空格激活，并把选择交给 `onSelect`。`disabled` 禁止激活。组内焦点和当前值由 [Tabs](../Tabs/Tabs.spec.md) 管理。

见 [标签切换示例](../Tabs/examples/panel-switching.tsx)。
