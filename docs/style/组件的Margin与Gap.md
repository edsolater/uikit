# 组件的 Margin 与 Gap

两段说明上下排列时，段落自己的 `margin-block` 就能把它们分开。“保存”和“取消”两个按钮要横向等距排列时，把它们放进 Flex，距离由 Flex 的 `gap` 决定。

## 组件默认只设 margin-block

组件在自己的 `.style.ts` 中用 [space](Mixin设计.md#空间与材质可以独立选择) 选择与上下文的距离。`margin` 中的数字是 `baseMargin` 的倍率。space 只为匹配 UIKit 流内条件的对象设置 `margin-block`。没有选择 `margin` 时，已有的外距保持原样。

| 与上下文的关系 | 组件样式 | 当前尺度 | 使用处 |
| --- | --- | --- | --- |
| 靠近相关内容 | `space({ margin: 0.5 })` | 半个 `baseMargin` | Input、Description |
| 保持常规间隔 | `space({ margin: 1 })` | 一个 `baseMargin` | Panel、Card、Divider |
| 明显分开 | `space({ margin: 3 })` | 三个 `baseMargin` | Group |

状态决定距离时，可以给 `margin` 传入 Atom。Button 在 `plain` 状态下把边距交给外部排版。Heading 需要上方分隔主题、下方靠近正文，因此按标题层级给出不对称的距离。

```ts
space({ margin: atom(0.5, { plain: 'omit' }) })

space({
  margin: atom('4.5rem 2.25rem', {
    '&[data-level="2"]': '3rem 1.5rem',
    '&[data-level="3"]': '2rem 1rem',
    '&:is([data-level="4"], [data-level="5"], [data-level="6"])': '1.5rem 0.75rem',
  }),
})
```

基础值和状态值都受流内条件约束。命中 `'omit'` 状态时，整条边距声明让位。Text 用 `'omit'` 作为基础值，只给段落和块级文字设置边距。

行内文字可以紧跟标点，同行按钮也可能紧挨着。普通文档流里的空格、换行和显式外边距都交给浏览器处理。

默认横排文字时，块方向是上下。使用 `writing-mode: vertical-lr` 时，块方向变成从左到右，`margin-block` 也跟着变成左右外边距。单独设置 `direction: ltr` 不会改变块方向。

Piv、Dode 等基础原语和 Content、Flex、Grid 等排版组件自身不加默认外边距。

## Content 收边，Flex 和 Grid 统一间距

Layout 表示排版职责。看一段距离由谁决定，先看哪个容器直接排列这组内容。

| 容器 | 怎样处理子项的 margin | 相邻间距 |
| --- | --- | --- |
| Panel、Card | 保留 | 子项自己决定 |
| Content | 只裁块方向首尾，保留显式的行内方向外边距 | 按普通文档流计算 |
| Flex、Grid | 清除参与布局的直系子项在两个方向的外边距 | 由容器的 gap 决定 |

### Content 的 margin-trim

两个相邻段落的 `margin-block` 都取 `baseMargin` 时，Content 用 `margin-trim: block` 裁掉第一段上方和第二段下方的外边距。满足折叠条件时，两段之间的距离仍是一个 `baseMargin`。

行内相邻按钮的左右外边距不会折叠。Content 保留调用方显式设置的 `margin-inline`，换行时也不额外裁掉每行两端的距离。

### Flex 和 Grid 自带 Gap

横向 Flex 用列间距分开同一行的项目，换行时用行间距分开各行。纵向 Flex 用行间距分开上下项目。Grid 同时组织行和列。两者都提供默认 gap，也都允许显式设为零。此时子项的默认 margin 不会重新出现。Flex 还提供 `compact`，用于更紧密的排列。

Flex 和 Grid 通过样式表重置子项的 margin。直接写在元素 `style` 上的 margin 优先级更高，仍会生效。

Gap 只出现在项或轨道之间。容器边界到内容之间的距离由容器的 `padding` 决定。浮层定位、对话框居中等用途的 margin 不参与流内重置。

## Panel 和 Card 为什么保留子项的 Margin

Panel 承载辅助信息，Card 承载一个可独立辨认的对象。它们自己也是信息单元，所以有默认 margin。它们可以用 padding 隔开边界和内容，同时让里面的组件保留自己的 margin。若要让内部内容收边或统一排列，再在里面使用相应的 Layout。

```mermaid
flowchart TD
    grid["Grid"] -->|"清除卡片外边距，用列间距分隔"| a["Card A"]
    grid -->|"同一行的另一项"| b["Card B"]
    a -->|"保留子项外边距"| text["说明文字"]
    b -->|"承载操作区"| flex["Flex"]
    flex -->|"清除按钮外边距，用自己的 gap"| save["保存"]
    flex --> cancel["取消"]
```

Grid 只排两张卡片。改变 Grid 的 gap 会改变卡片之间的距离，卡内说明文字的 margin 和两个按钮之间的距离都应保持原样。判断一段距离归谁管，先找出它隔开的两个对象，再看谁在直接排列它们。
