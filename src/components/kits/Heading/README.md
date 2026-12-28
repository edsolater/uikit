# Heading · 显示随内容层级自动定级的标题。Title 是同一组件的别名，寻址使用 Heading

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

组件没有专用命令。通用入口 `Heading.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `level` | `NestingLevel<HeadingLevel>` | 通常省略，使用默认的 auto。沿用最近 Content 的层级，独立使用为一级，最高六级。 |
| `description` | `JSXable` | 附属于本板块标题的补充说明。 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

[样式内部使用](./styles.ts)的 Token 有 `headingLevel`、`headingTextSize`。

## Heading、Title 与 Description

`use={link({ href })}` 在整个标题区域外包裹原生锚点，标题和说明共用一个链接。Heading 的 `domRef` 始终指向标题元素。传入 `id` 时优先使用，清空后恢复跟随当前标题文字。

Heading 标识界面板块的主题和层级，为主标题提供定位 ID。一个内容块最多拥有一个 Heading。独立子块可以拥有自己的 Heading。标题可包含文字、图片或其他行内内容。

`Title` 是 `Heading` 的正式别名。`Heading` 偏向界面区域的标题，`Title` 偏向文章、章节等传统文档流中的内容标题。按表达意图选择名称。两者共用实现、组件身份、类型、说明与层级规则。

省略 `level` 使用默认 `auto`，沿用最近的 Content 的层级。独立标题从一级开始，最多呈现到六级。层级在实例创建时确定，决定默认的 `h1` 到 `h6` 和对应样式。显式 `as` 优先决定标题标签。

Flex 和 Grid 只组织排版，标题会沿 Kit 祖先链穿过它们查找 Content。只有用户明确指定某个标题的固定层级时才传数字，数字只影响该标题。Agent 不得自行传入 `level`，也无需显式写 `auto`。原文已经给出的层级（例如 Markdown 的 `#` 数量）按原文解析，不由调用方另行定级。

先判断标题描述的内容。并列主题放在同一父块下各自的内容块中，从属主题才嵌入上一级内容块。层级不符合预期时先检查内容归属和祖先链，禁止为调整字号或凑层级添加空壳 Content。组件自己拥有的标题由组件与其内容一起组织。

Description 是可选辅助内容，使用 `description` 明确归属于对应的 Heading。`description` 接受与 `Piv` 的 `children` 相同的内容和响应式来源。两者可以独立更新，说明不参与 Heading 的定位 ID；主体和说明作为一个布局单元，说明字号随所属标题自然继承。

Heading 在可用宽度内自然伸缩；主标题超出时以单行省略号显示，完整文字仍保留在 DOM 和自动生成的定位 ID 中，动态更新继续生效。裁切只作用于主标题，Description 作为兄弟内容保留完整显示。

Heading 的标题单元按层级设置上下外边距。标题与上一主题隔得更远，与所属正文更贴近。普通流保留这些外边距，Content 裁掉触及块首尾的外边距，Flex 和 Grid 以自身的 `gap` 排列直接子项。Description 设置自己的外边距，标题单元以 `margin-trim: block` 裁掉触及首尾的部分，保留标题与说明之间的距离。

```tsx
<Content label="任务">
  <Title description="本章说明">任务</Title>
  <Text>复核交接清单</Text>
</Content>
```
