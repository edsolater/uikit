# Section

Section 表达页面或文章中展开一个主题的章节，例如研究报告的「样本范围」。独立子主题各用自己的 Section 和 Heading。

原生 `section` 根直接使用 Content 的普通文档流、同级留白和四周裁切。Section 与 Content 共用一个 DOM 节点。可用 `label` 为主题区域命名，用 Heading 显示可见标题。原生节点声明与 Controller 沿用 Kit 契约。

```tsx
<Section label="样本范围">
  <Heading level={2}>样本范围</Heading>
  <Text>纳入本周已通过复核的记录。</Text>
</Section>
```

[研究结果示例](examples/research-result.tsx) 中的 Section 承接当前页面的主要信息，统计说明由相邻的 [Panel](../Panel/SPEC.md) 补充。
