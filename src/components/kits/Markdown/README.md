# Markdown · 阅读 Markdown 内容

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

组件没有专用命令。通用入口 `Markdown.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `children` 必填 | `string` | Markdown 源文本 |
| `renderers` | `MarkdownRenderers` | 按内容类型定制渲染方式 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

从 `@edsolater/uikit` 导入。

`markdownBlockSpace`

[样式内部使用](./styles.ts)的 Token 有 `markdownAlign`。
