# Content · 组织内容排版

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

组件没有专用命令。通用入口 `Content.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

仅接收 [Kit 公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

Content 在一个普通文档流里组织标题、文字、图片和组件。它裁掉块方向首尾的外边距，保留相邻块的自然间距和显式的行内方向外边距，文本和组件沿用浏览器的换行规则。对话框、弹出层、全屏以及独立定位的元素保持自身的定位边距。

根节点默认为 `div`。[Article](../Article/README.md) 和 [Section](../Section/README.md) 复用 Content 的收边行为，分别使用原生 `article` 和 `section`。Content 的节点声明、实例名称及 Controller 由 Kit 提供。

最外层 Content 为一级，嵌套时在最近的 Content 层级上加一。[Main](../Main/README.md) 使用原生 `main`，从一级开始。Heading 和它的别名 Title 读取最近的标题层级，Flex 和 Grid 只组织排版。并列主题各自成块，只有真实的从属关系才使用嵌套。不得为得到某一级标题而额外包裹 Content。

无序列表可用 `as="ul"` 保留原生列表语义，并以 `li` 为直系子项。例如，[Group](../Group/README.md) 可用 `as="li"` 表达同一主体的信息。

```tsx
<Content>
  <Heading>本周研究结果</Heading>
  <Text>已整理通过复核的样本。</Text>
</Content>
```

需要把多个内容区域并排或按网格组合时，由 Flex 或 Grid 管理这些区域之间的间隙。
