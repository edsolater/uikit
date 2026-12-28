# Panel · 组织主体的辅助信息

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts)

## Command

组件没有专用命令。通用入口 `Panel.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

仅接收 [Kit 公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

Panel 承载围绕当前主题的辅助信息，例如统计口径、背景资料或可独立查阅的术语说明。

Panel 直接用 Piv 渲染一个原生 `aside`，组件结构中只有 Panel 身份。Panel 不参与标题层级计算。内部 Heading 沿用最近的 Content 层级，没有 Content 时从一级开始。Panel 自身带有默认块方向外边距，直系子项保留各自的外边距。辅助内容摆放在主体旁边还是下方，由外层 Flex 或 Grid 决定。

可用 `label` 为辅助区域命名，用 Heading 显示可见标题。原生节点声明与 Controller 沿用 Kit 契约。

```tsx
<Panel label="统计口径">
  <Heading>统计口径</Heading>
  <Text>记录按最初提交的周次统计。</Text>
</Panel>
```

需要让一段文档内容收边时，在 Panel 内显式使用 [Content](../Content/README.md)。如果标题命名整个辅助区域，让 Heading 直接放在 Panel 下。

[研究结果示例](../Section/examples/research-result.tsx) 将 Panel 与主线 [Section](../Section/README.md) 放在同一界面中。
