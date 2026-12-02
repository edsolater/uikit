# Article 设计规格

Article 属于 [语义组件](../../../../docs/guide/语义组件.md)，表达独立成篇、能够脱离周围结构理解的完整阅读主体。通过 [Block](../Block/SPEC.md) 创建原生 `article` 并裁切首尾外边距，承载皮肤由组合中的 Card 等组件提供。

## 独立正文

```tsx
<Article>独立正文</Article>
```

Article 固定使用原生 `article`，不提供 `as` 标签选择或承载组件协议。普通分组或仅需视觉卡片时，不为此套用 Article。

## 显式组合 Card

```tsx
<Card large>
  <Article>需要视觉容器的正文</Article>
</Card>
```

这是 Card 承载独立正文的常规场景，外层 Card 根节点与内层 `article` 各自存在。Card 的尺寸、材质和原生属性直接写在 Card 上。两个组件分别拥有 Marker、ref 和实例集合，各自的 Block 承接对应真实根。

Article 内也可以包含作为正文组成部分的资料卡片。两种方向含义不同，不规定组件的固定嵌套顺序，见 [组件嵌套](../../../../docs/guide/组件嵌套.md)。

## Props 与实例控制

`ArticleProps` 复用除 `as` 之外的 `PivProps<'article'>`，保留公共实例名称与结构显示选择，并加上自身 `ref`：

| 属性                          | 用途                                                         |
| ----------------------------- | ------------------------------------------------------------ |
| `children`                    | 完整正文，可组合文字、标题或视觉容器，保留来源更新           |
| `label`、`descriptionDisplay` | 实例名称及结构查看中的显示选择                               |
| `id`、`class`、`style`        | 正文根的身份与调用方必要布局                                 |
| `htmlProps`、`on`、`domRef`   | 原生 article 的属性、事件与 DOM 引用                         |
| `if`、`shadowProps`、`is`     | 既有显示、低优先级来源与附加能力                             |
| `ref`                         | 接收 Article 自己的 Controller，不替代组合中 Card 的实例引用 |

`ArticleController.props` 通过既有字段状态干预正文输入，不包含 `as` 或 Card 的 `size`、`variant`。嵌套 Card 的引用只操作该 Card。

## 内容边界与样式

同根的 `.Block` 规则裁切正文首尾的外边距，保留中间正文间距。独立的裸 `article` 和 `section` 保持自己的样式，嵌套 Card 继续拥有自己的内边距与材质。

需要 App 布局约束时，由调用方声明正文在该布局中的位置和可收缩尺寸，不把页面布局或视觉皮肤变成 Article 默认值。
