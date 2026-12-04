# Panel

Panel 承载围绕当前主题的辅助信息，例如统计口径、背景资料或可独立查阅的术语说明。

原生 `aside` 根直接使用 Content 的普通文档流、同级留白和四周裁切。Panel 与 Content 共用一个 DOM 节点。可用 `label` 为辅助区域命名，用 Heading 显示可见标题。原生节点声明与 Controller 沿用 Kit 契约。辅助内容摆放在主体旁边还是下方，由外层 Flow 或 Grid 决定。

```tsx
<Panel label="统计口径">
  <Heading level={3}>统计口径</Heading>
  <Text>记录按最初提交的周次统计。</Text>
</Panel>
```

[研究结果示例](../Section/examples/research-result.tsx) 将 Panel 与主线 [Section](../Section/SPEC.md) 放在同一界面中。
