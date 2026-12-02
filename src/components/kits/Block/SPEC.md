# Block

## 为什么有 Block

UIKit 的非叶子组件需要在同一真实根承载子结构，并处理子内容到达块首尾的外边距。Block 集中承担这项共同职责。Article 可以专心表达独立正文，Flow 和 Grid 可以专心排列子项。Piv 负责创建原生节点、绑定声明与更新内容。

## 怎样组合

定义容器时，将 Block 写成返回模板的根，在其内部表达真正的子结构。下面是 Article 核心中的返回模板。

```tsx
<Block as="article" shadowProps={props} class={name}>
  {props.children}
</Block>
```

Article 和 Block 都有组件身份，两个边界指向同一个原生 `article`。调用方的 Article Controller、样式配置和定义职责仍属于 Article。Block 把收到的原生字段和节点引用交给 Piv。

```mermaid
flowchart LR
    Article[Article：正文语义与实例] -->|以此为模板根| Block[Block：子结构与首尾裁切]
    Block -->|转交标签、字段和内容| Piv[Piv：创建与绑定]
    Piv --> Root[一个原生 article]
```

Article、Flow、Grid、Page、NavigationRegion、Details、Loop、Markdown、Stat、StableCell、Table 和 Database 的承载根直接使用 Block。Board 和 Card 共用的承载模板也返回 Block。Field 与 FormField 通过 Flow、MessageBoard 通过 Board 到达同一承载根，原有容器继续负责布局或材质。

Text、标题、说明、Divider、Button 和 Input 类控件是叶子。文字内容、辅助描述和控件的私有 DOM 继续服务于自身语义。布局 Block 可排布多个内容单元。一个内容块最多拥有一个 Heading，独立嵌套内容块的 Heading 归属子块。

## 原生输入与边界

`BlockProps<Tag>` 沿用 [Piv 的节点输入](../../../../docs/reference/Piv.md)。标签默认 `div`，语义根可以用 `as="article"`、`as="section"` 等明确选择。语义由标签和调用方提供的 `htmlProps` 决定，需要分组角色时可显式声明。可选的 `label` 支持直接值、补充声明和 Plugin，原生名称和 Block 标注使用同一合并结果。

`if` 沿用 Piv 的存在条件，首次为真才创建节点和子内容，之后随显隐复用。节点引用用 `domRef`，所属 Kit 的组件 `ref` 继续由 Kit 交付。

Block 默认以 `margin-trim: block` 裁切块方向首尾外边距。子项之间的空白、Flex 或 Grid 排列、定位和皮肤由实际容器承担。

[具名编辑区域示例](examples/named-region.tsx)用一个 `section` 承载标题、说明和输入字段，裁切标题触及区域首边缘的外边距。
