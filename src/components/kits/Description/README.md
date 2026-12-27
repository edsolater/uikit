# Description · 显示补充说明

[组件实现](./Description.tsx) · [输入声明](./Description.prop.ts)

## Command

组件没有专用命令。通用入口 `Description.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

仅接收 [Kit 公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

[样式内部使用](./Description.style.ts)的 Token 有 `descriptionTextSize`、`descriptionFontWeight`、`descriptionColor`。

Description 承载 Heading 的可选辅助内容，归属由 `description` 输入表达。说明可以包含文字、图片或组件，不参与 Heading 的主标题定位 ID。

Description 自己定义辅助字号、字重、主题文字材料和半个 `baseMargin` 的块方向外边距。字号相对所属标题继承。块方向留白使说明贴近标题，行内方向默认对齐标题。Description 裁切内容首尾的块外边距，标题单元裁切说明在单元边缘的外边距。
