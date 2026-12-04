# Heading、Title 与 Description

Heading 标识界面板块的主题和层级，为主标题提供定位 ID。一个内容块最多拥有一个 Heading。独立子块可以拥有自己的 Heading。Title 从正文提取，可包含文字、图片或其他组件。

Description 是可选辅助内容，使用 `description` 明确归属于某个 Heading 或 Title。`description` 接受与 `Piv` 的 `children` 相同的内容和响应式来源。两者可以独立更新，说明不参与 Heading 的定位 ID；主体和说明作为一个布局单元，说明字号随所属标题自然继承。

Heading 在可用宽度内自然伸缩；主标题超出时以单行省略号显示，完整文字仍保留在 DOM 和定位 ID 中，动态更新继续生效。裁切只作用于主标题，Description 作为兄弟内容保留完整显示。

Content 负责标题与相邻正文之间的阅读留白。Description 设置自己的外边距，单元以 `margin-trim: block` 裁切触及首尾的子项外边距，保留标题与说明之间的间距。Heading 通过层级与留白呈现主题，块间分隔由共同布局组件负责。

```tsx
<Content label="任务">
  <Heading level={2} description="板块说明">任务</Heading>
  <Title description="内容说明">复核交接清单</Title>
</Content>
```
