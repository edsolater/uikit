# InputRange · 调整范围内的数值

[组件实现](./InputRange.tsx) · [输入声明](./InputRange.prop.ts)

## Command

组件没有专用命令。通用入口 `InputRange.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

通过 `htmlProps` 传入 `min`、`max`、`step` 和 `value`，用 `on.input` 接收滑动时的输入。

仅接收 [Kit 公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

[样式内部使用](./InputRange.style.ts)的 Token 有 `inputRangeOpacity`。
