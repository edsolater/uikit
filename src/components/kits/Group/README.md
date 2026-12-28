# Group · 归组同一主体的信息

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts)

## Command

组件没有专用命令。通用入口 `Group.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

仅接收 [Kit 公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

Group 组织共同描述同一主体的内容。例如，一个模型的名称、用途和指标共同组成一组。Group 自带块方向外边距，组内仍由内容和所用组件决定怎样排列。

Group 默认使用普通 `div`，在无序列表中可用 `as="li"` 保留原生列表项语义。它可以独立使用。[Content](../Content/README.md) 裁掉触及块首尾的直系外边距。Flex 和 Grid 通过自己的 `gap` 排列直系子项。
