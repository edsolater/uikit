# Panel

Panel 承载围绕当前主题的辅助信息，例如统计口径、背景资料或可独立查阅的术语说明。

Panel 直接用 Piv 渲染一个原生 `aside`，组件结构中只有 Panel 身份。Panel 不参与标题层级计算。内部 Heading 沿用最近的 Content 层级，没有 Content 时从一级开始。Panel 自身带有默认块方向外边距，直系子项保留各自的外边距。辅助内容摆放在主体旁边还是下方，由外层 Flex 或 Grid 决定。

可用 `label` 为辅助区域命名，用 Heading 显示可见标题。原生节点声明与 Controller 沿用 Kit 契约。

```tsx
<Panel label="统计口径">
  <Heading>统计口径</Heading>
  <Text>记录按最初提交的周次统计。</Text>
</Panel>
```

需要让一段文档内容收边时，在 Panel 内显式使用 [Content](../Content/SPEC.md)。如果标题命名整个辅助区域，让 Heading 直接放在 Panel 下。

[研究结果示例](../Section/examples/research-result.tsx) 将 Panel 与主线 [Section](../Section/SPEC.md) 放在同一界面中。
