# Tabs

`Tabs` 在页面的同一区域切换一组相互独立的内容。调用方提供候选、当前值、选择回调与内容工厂。

- `label` 为整组标签命名。`items` 提供顺序、唯一的 `value`、可见 `label` 与可选的 `disabled`。
- `value` 由调用方控制。`onChange` 在选择另一项时收到该项的值。面板由 `children(value)` 生成，只有当前面板挂载内容。
- 每个标签与面板双向关联。缺省自动生成组内 ID，也可通过公共 `id` 指定。
- Tab 键进入当前标签。方向键在启用标签之间循环移动焦点，Home 和 End 定位首尾。点击、Enter 或空格才提交切换。

见 [标签切换示例](examples/panel-switching.tsx)。
