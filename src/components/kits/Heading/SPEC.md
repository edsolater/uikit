# Heading、Title 与 Description

Heading 标识界面板块的主题和层级，为主标题提供定位 ID。一个内容块最多拥有一个 Heading。独立子块可以拥有自己的 Heading。Title 从正文提取，可包含文字、图片或其他组件。

`level` 可省略，默认是 `auto`。自动层级读取 Kit 实例链中最近的上级 Heading，在它最终使用的层级上加一。无上级 Heading 时为一级，最多为六级。手动传入 `1` 到 `6` 时，当前标题和下方自动标题都以该值为基准。层级在实例创建时确定，同时选择原生 `h1` 到 `h6` 和对应样式。

这里的上级指 Kit 祖先。两个兄弟 Heading 或写在子 Section 之前的 Heading 不会向彼此传递层级。需要明确表达这种结构时，可以手动指定层级。

Description 是可选辅助内容，使用 `description` 明确归属于某个 Heading 或 Title。`description` 接受与 `Piv` 的 `children` 相同的内容和响应式来源。两者可以独立更新，说明不参与 Heading 的定位 ID；主体和说明作为一个布局单元，说明字号随所属标题自然继承。

Heading 在可用宽度内自然伸缩；主标题超出时以单行省略号显示，完整文字仍保留在 DOM 和定位 ID 中，动态更新继续生效。裁切只作用于主标题，Description 作为兄弟内容保留完整显示。

Content 负责标题与相邻正文之间的阅读留白。Description 设置自己的外边距，单元以 `margin-trim: block` 裁切触及首尾的子项外边距，保留标题与说明之间的间距。Heading 通过层级与留白呈现主题，块间分隔由共同布局组件负责。

```tsx
<Content label="任务">
  <Heading level={2} description="板块说明">任务</Heading>
  <Title description="内容说明">复核交接清单</Title>
</Content>
```
