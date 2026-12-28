# Divider · 分割信息内容

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

组件没有专用命令。通用入口 `Divider.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

仅接收 [Kit 公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

Divider 用原生 `<hr>` 标记同一内容块内需要明确表达的断点。普通段落用留白分开。Divider 有独立的组件定位身份，在示例目录中属于一级语义组件。

[场景转场示例](examples/scene-transition.tsx)从渡轮靠岸的一幕直接切到多年后的档案室。作者用 Divider 标记叙事中断的位置，前后两幕仍属于同一篇故事。
