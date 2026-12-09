# Tab

`Tab` 显示一个可选择的面板标签，由 `selected` 表达当前状态。

标签通过 `panelId` 关联面板，通过 `id` 供面板反向引用。默认 Piv 宿主通过 `role="tab"` 表达标签语义。Clickable 处理鼠标、Enter 与空格激活，并把选择交给 `onSelect`。空格按下时阻止页面滚动。`disabled` 声明禁用状态、退出 Tab 键顺序并禁止激活。组内焦点和当前值由 [Tabs](../Tabs/Tabs.spec.md) 管理。

见 [标签切换示例](../Tabs/examples/panel-switching.tsx)。
