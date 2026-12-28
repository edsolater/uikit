# Main · 页面主要内容

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts)

## Command

组件没有专用命令。通用入口 `Main.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

仅接收 [Kit 公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

Main 用一个原生 `<main>` 表达页面主要内容，以 Content 的一级作为页面大纲起点。可直接组合 Heading、Section、Article 等组件。Page 以 Main 为根，并组织可选标题、说明与操作。

```tsx
<Main>
  <Heading>项目概览</Heading>
  <Section>
    <Heading>近期进展</Heading>
  </Section>
</Main>
```
