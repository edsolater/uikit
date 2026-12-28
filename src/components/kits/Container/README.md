# Container · 组织子项的排版空间

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts)

## Command

组件没有专用命令。通用入口 `Container.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

仅接收 [Kit 公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

Container 组织排版空间，默认由外部布局分配宽度。后代可以用 `@container (inline-size < 30rem)` 或 `cqi` 随可用空间调整呈现。需要保留标题层级和段落阅读间距时，将 Content 放入 Container。

Container、Flex 和 Grid 清除普通直接子项的外边距，间距由容器安排。对话框、带 popover 属性的元素及全屏元素自行定位，保留自身外边距。子项内部排版不受影响。

Flex 和 Grid 直接使用 Container 作为根节点，不额外包裹元素。两者默认关闭行内尺寸隔离，可以由内容撑宽。需要查询边界时，在分配空间的位置使用 Container。嵌套时，未命名的行内尺寸查询匹配最近的可用查询容器。
