# Section · 组织主体中的一个主题

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

组件没有专用命令。通用入口 `Section.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

仅接收 [Kit 公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

Section 表达页面或文章中展开一个主题的章节，例如研究报告的「样本范围」。独立子主题各用自己的 Section 和 Heading。

Section 自带块方向外边距。原生 `section` 根复用 Content 的文档流和块首尾裁切，两者共用一个 DOM 节点。可用 `label` 为主题区域命名，用 Heading 显示可见标题。原生节点声明与 Controller 沿用 Kit 契约。

```tsx
<Section label="样本范围">
  <Heading>样本范围</Heading>
  <Text>纳入本周已通过复核的记录。</Text>
</Section>
```

[研究结果示例](examples/research-result.tsx) 中的 Section 承接当前页面的主要信息，统计说明由相邻的 [Panel](../Panel/README.md) 补充。
