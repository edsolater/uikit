# Heading、Title 与 Description

Heading 标识界面板块，通过层级与分隔形成板块边界；Title 是正文内容的提取，可包含文字、图片或其他组件。正文由调用方组织，不自动放进标题。

Description 是可选辅助内容，使用 `description` 明确归属于某个 Heading 或 Title。两者可以独立更新，说明不参与 Heading 的定位 ID；主体和说明作为一个布局单元，说明字号随所属标题自然继承。

Heading 和 Title 各自拥有 before、after 与 gap，并通过共同父节点的 CSS 变量交给主标题和所属 Description。主标题使用 before 与 after；紧随其后的 Description 用 `gap - after` 作为上外边距，并用 after 承接整组下外边距。变量使用 rem 或 px 的统一基准；默认 after 为零或不小于 gap，使相邻外边距折叠后得到目标间距。

主题修改 gap 或 after 时，也须保持 after 为零或不小于 gap，才能维持这一折叠结果。

Block 只裁剪实际到达区域首尾的外边距，不穿透 Flow、Grid 等独立布局边界；标题与说明之间的间距不属于区域首尾。

```tsx
<Heading level={2} description="板块说明">任务</Heading>
<Title description="内容说明"><Image /></Title>
```
