# Grid · 按行列排列界面项

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

组件没有专用命令。通用入口 `Grid.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

样式配置可直接写成 `$gap`、`$columnRule`、`$rowRule`、`$grow`、`$columns`、`$columnSpan`、`$responsive`、`$fill`。

仅接收 Kit 公共输入。[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

[样式内部使用](./styles.ts)的 Token 有 `gridColumns`、`columns`、`gridColumnSpan`、`gridGap`、`gridColumnRule`、`gridRowRule`、`fillFlex`、`flex`、`alignment`、`minBlockSize`、`autoRows`。

Grid 通过行列轨道分配界面空间。默认单列，可用 `$columns` 指定等宽列数或列模板，并在窄屏回到单列。沿单一主轴顺序排列时用 Flex。标题、段落和图文说明按 Content 的普通文档流呈现。

直接使用 [Container](../Container/README.md) 作为布局根，清除普通直接子项的外边距，以 `gap` 控制间距。保留内容撑宽能力和外层尺寸查询范围。
