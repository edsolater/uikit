# Heading 与 Description

当插件为 Heading 提供 `as: "a"` 时，现有的外层标题区域渲染成原生锚点，内层保留自动推导的 `h1`–`h6`。说明属于同一个链接区域。此时公开的 DOM 引用指向链接区域，普通 Heading 的引用指向原生标题。

Heading 标识界面板块的主题和层级，为主标题提供定位 ID。一个内容块最多拥有一个 Heading。独立子块可以拥有自己的 Heading。标题可包含文字、图片或其他行内内容。旧名称 `Title` 已弃用，直接指向 `Heading`。

省略 `level` 使用默认 `auto`，沿用最近祖先 Content 的层级。独立标题从一级开始，最多呈现到六级。层级在实例创建时确定，同时选择原生 `h1` 到 `h6` 和对应样式。

Flex 和 Grid 只组织排版，标题会沿 Kit 祖先链穿过它们查找 Content。只有原文或明确的大纲要求固定层级、且 Content 结构无法表达时，才在调用处说明原因并传数字。数字只影响该标题。

Description 是可选辅助内容，使用 `description` 明确归属于对应的 Heading。`description` 接受与 `Piv` 的 `children` 相同的内容和响应式来源。两者可以独立更新，说明不参与 Heading 的定位 ID；主体和说明作为一个布局单元，说明字号随所属标题自然继承。

Heading 在可用宽度内自然伸缩；主标题超出时以单行省略号显示，完整文字仍保留在 DOM 和定位 ID 中，动态更新继续生效。裁切只作用于主标题，Description 作为兄弟内容保留完整显示。

Content 负责标题与相邻正文之间的阅读留白。Description 设置自己的外边距，单元以 `margin-trim: block` 裁切触及首尾的子项外边距，保留标题与说明之间的间距。Heading 通过层级与留白呈现主题，块间分隔由共同布局组件负责。

```tsx
<Content label="任务">
  <Heading description="板块说明">任务</Heading>
  <Text>复核交接清单</Text>
</Content>
```
