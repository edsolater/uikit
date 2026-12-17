# Content

Content 在一个普通文档流里组织标题、文字、图片和组件，并保留相邻内容之间的阅读间距。首尾的块方向外边距裁掉，普通直接子项的行内方向外边距归零。与 [Container](../Container/SPEC.md) 一样，保留对话框、弹出层和全屏元素自身的定位边距。

根节点默认为 `div`。[Article](../Article/Article.spec.md)、[Section](../Section/SPEC.md) 与 [Panel](../Panel/SPEC.md) 都直接复用 Content 的排版，分别通过 `as` 选择原生 `article`、`section` 与 `aside` 根。需要表达这三种内容身份时使用对应组件。Content 的节点声明、实例名称及 Controller 由 Kit 提供。

Content 建立一个标题层级。最外层为一级，内层在最近的 Content 层级上加一。[Main](../Main/SPEC.md) 使用原生 `main`，从一级开始。Heading 和它的别名 Title 读取所属 Content 的层级，Flex 和 Grid 只组织排版。并列主题各自成块，只有真实的从属关系才使用嵌套。不得为得到某一级标题而额外包裹 Content。

无序列表可用 `as="ul"` 保留原生列表语义，并以 `li` 为直系子项。例如，[Group](../Group/SPEC.md) 可用 `as="li"` 表达同一主体的信息。

```tsx
<Content>
  <Heading>本周研究结果</Heading>
  <Text>已整理通过复核的样本。</Text>
</Content>
```

Content 负责内容流内的间距。需要把多个内容区域并排或按网格组合时，由 Flex 或 Grid 管理这些区域之间的间隙。
