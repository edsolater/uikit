# Mixin 设计

**Mixin 是样式的组织者，具体样式是技术的使用者。** Mixin 按人对界面形成的印象，把相关的样式声明组织在一起。每条具体样式按需要使用 Token、Atom、条件或 CSS 本身的能力。即使声明写在 Mixin 内部，这个分工也不变。

“这个东西可以点”就是一个清晰的印象，足以让 `clickable` 成为一个 Mixin。读者从名字和必要的参数就应当能想象效果。用普通 TypeScript 函数封装这些选择，固定效果也可以直接用声明对象表达。

## 不同印象可以重叠

同一条轮廓，既能让人看清边界，也能告诉人键盘焦点停在哪个操作上。单独调整轮廓时用 `boundary`。要让可点击的对象在聚焦时显示轮廓，直接用 `clickable({ focusColor: 'currentColor' })`。它在内部复用 `boundary`，调用者一次就能表达这份反馈。

**一个 CSS 属性可以参与多种印象。** 例如 `shrinkableText` 把最小宽度、单行排版和溢出省略放在一起。即使 `size` 能设置最小宽度，`contentText` 能设置换行，也应保留这个完整的效果。

业务也可以定义自己的 Mixin。假设业务用 `grid()` 表达一组卡片排成网格的印象，列数与间距就可以一起选。间距同时影响疏密感，其他表达留白的 Mixin 也可以提供它。通用 Mixin 仍然无需知道卡片的用途。

## Mixin 能力索引

**同一组样式中，对整体认知贡献越大的 Mixin 越靠前。** 先让读者看懂组件整体，再逐步展开局部。`elevation` 表达整个对象的视觉层次，排在解释前景色和背景色的 `paint` 之前。所有 Mixin 写完，再补普通 CSS。

从 `@edsolater/uikit/style-system` 导入所需项，按下表的默认顺序交给 `rules`。只写当前元素需要的项。点击名称可以查看类型和示例。

| 顺序 | Mixin | 类别 | 读者能看出什么 | 常用写法 |
| --- | --- | --- | --- | --- |
| 1 | [elevation](../../src/style-system/pieces/mixins/base/elevation.ts) | 基础 | 对象浮起多高、整体有多淡 | `elevation({ shadow: 'raised', opacity: 0.8 })` |
| 2 | [size](../../src/style-system/pieces/mixins/base/size.ts) | 基础 | 对象的宽高和沿书写方向的尺寸 | `size({ minBlockSize: '2em', minWidth: 0 })` |
| 3 | [space](../../src/style-system/pieces/mixins/base/space.ts) | 基础 | 内外留白及其方向 | `space({ margin: 3, padding: { inline: 2 } })` |
| 4 | [contentLayout](../../src/style-system/pieces/mixins/base/contentLayout.ts) | 基础 | 子项怎样排列、对齐和分隔 | `contentLayout({ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' })` |
| 5 | [boundary](../../src/style-system/pieces/mixins/base/boundary.ts) | 基础 | 边框、圆角与轮廓 | `boundary({ radius: '8px', outline: { value: '2px solid', offset: '2px' } })` |
| 6 | [material](../../src/style-system/pieces/mixins/base/material.ts) | 基础 | 表面有什么质感 | `material({ name: 'frostedAcrylic', blur: '24px' })` |
| 7 | [paint](../../src/style-system/pieces/mixins/base/paint.ts) | 基础 | 前景与背景各是什么颜色 | `paint({ fg: '#222', bg: 'white' })` |
| 8 | [contentText](../../src/style-system/pieces/mixins/base/contentText.ts) | 基础 | 字体、行距、换行与文字装饰 | `contentText({ lineHeight: 1.5, overflowWrap: 'anywhere' })` |
| 9 | [clickable](../../src/style-system/pieces/mixins/effects/clickable.ts) | 具体效果 | 操作时有什么反馈 | `clickable({ press: true })` |
| 10 | [shrinkableText](../../src/style-system/pieces/mixins/effects/shrinkableText.ts) | 具体效果 | 空间不足时文字怎么显示 | `shrinkableText` |

**按组件最重要的特征调整默认顺序。** 工具栏的特征是操作如何排列，可以先写 `contentLayout`。文章标题靠字号和字重传达层级，可以先写 `contentText`。读到前几项就能大致画出这个组件，顺序就达到了目的。具体组合见[样式文件写法](样式文件写法.md#声明与组合)。

**基础 Mixin** 表达大小、留白、层次等基础印象。使用者可以只改变其中一项，例如增大最小高度，无需同时选择阴影。只透传一个合理的 CSS 属性也能构成基础入口。

**具体效果 Mixin** 表达可点击、放不下时省略文字等更具体的印象。两类 Mixin 都可以直接组织样式声明，也可以组合其他 Mixin。

每个 Mixin 的公开注释都要说明它表达什么印象、组合时的默认位置及理由。容易混淆时，写清楚效果作用于谁、何时选用它，以及省略选项时会保留哪些已有样式。

## 沿用能直接想象效果的词汇

**已有的词汇能准确、直观地表达意图时，就沿用它。只有新词能表达额外的选择，才引入新词。** 阅读调用时，应该能想象哪里会变、往哪个方向变。

以 `space({ margin: 3 })` 为例，一眼能看出外距是常规值的三倍。写成“明显分开”会丢掉外距的位置和三倍这个量。

新词要能说明它多表达了什么。例如 `density: 'compact'` 同时选择两个方向的内距比例，并让留白跟随字号变化。只想留两倍内距时，直接写 `padding: 2`。

## 从意图到声明

```mermaid
flowchart LR
  part[组件或插件的样式] -->|选择印象| effect[Mixin]
  effect -->|组织| declarations[具体样式声明]
  part -->|按需直接补充| declarations
  key[Key] -->|描述声明目标| declarations
  declarations -->|按需使用| materials[Token、Atom、条件等]
  part -->|指定作用对象| entry[rules]
  declarations -->|登记| entry
  entry --> compiler[Compiler] --> css[CSS 规则]
```

[Group 的样式](../../src/components/kits/Group/Group.style.ts)用 `space({ margin: 3 })` 选择三倍外距。[space](../../src/style-system/pieces/mixins/base/space.ts) 负责组织间距声明。其中的 `margin-block` 用 `baseMargin` 换算长度，用 Atom 和 `isInFlowItem` 限定生效范围。Group 只需决定留多少外距，无需再拼一遍环境判断。编译器沿通用协议处理声明，无需认识 Group。

**Mixin 组织同一种印象所需的声明，每条声明按自己的职责响应环境。** 例如，假设某个区域通过 [Context Token](Token使用方法.md#context-token) 表达禁用环境，`clickable` 组织的光标样式可以据此改变光标。至于文字是否变淡，由负责文字外观的样式决定。需要环境信息时，先复用已有条件和 Token，缺少的能力沿现有机制扩充。

## 通用 Mixin 能知道什么

**通用 Mixin 只理解自己所在层级的视觉意图。** 组件知道自己要呈现什么对象，负责把具体用途翻译成通用的视觉选择。每增加一种组件，都应该能先用已有的视觉语言描述它。

| 谁在作决定 | 能说清的意图 |
| --- | --- |
| 业务 | 把「创建副本」和「分享」提供给用户 |
| Menu 与 menu 插件 | 把命令排成容易扫读的列表，整行高亮，文字旁的空白也能点击 |
| 通用 space | 让内容与自身边界靠得紧凑，文字增大时仍有余量 |

因此，`space('actionRow')` 是一个越界反例。它虽然隐藏了 CSS，却要求 space 认识操作行。即使调用时省略角色名，内部通过类名、插件标记或调用者身份选择菜单专用规则，也会造成同样的依赖。

用三个问题检查这条边界。

- **独立性。** 去掉组件名、动作和业务数据，还能描述并判断这个视觉效果吗？
- **可组合性。** 两个对象需要相同的紧凑程度，但轮廓和交互不同，能否复用同一选择，再各自决定差异？
- **扩展性。** 新组件能否直接复用已有的效果？如果出现了另一种清晰的印象，即使已有属性足以拼出效果，也可以用新的 Mixin 完整表达它。

## 空间与材质可以独立选择

```ts
import { boundary, contentLayout, material, rules, space } from '@edsolater/uikit/style-system'

rules('.Note', [
  space({ margin: 3, padding: 2 }), // 默认尺度下，块方向外距 24px，四边内距 16px
  contentLayout({ mode: 'row', gap: '8px' }),
])
rules('.Overlay', [
  boundary({ radius: '12px' }),
  material({ name: 'frostedAcrylic', blur: '24px' }),
])
```

- `size` 先写逻辑尺寸，再写物理宽高。以 [Label](../../src/components/kits/Label/Label.style.ts) 为例，`minBlockSize` 在横排时预留高度，竖排时与 `minWidth` 一同约束宽度，后者为零时允许标签收窄。
- `margin` 设置流内的块方向外距，只设末端用 `marginBlockEnd`。数字乘以 `baseMargin`，例如 `0.5` 表示半倍外距。显式行向外距 `marginInline` 在定位后仍生效，常用 `'auto'` 使限宽内容居中。详见[组件的 Margin 与 Gap](组件的Margin与Gap.md)。
- `padding` 设置内容到边缘的留白。单个数字或指定方向的数字乘以 `baseSpace`。`padding: { left: 2 }` 只给左侧留两倍内距，`padding: { inlineStart: 2 }` 则跟随行首方向。具体长度可直接写，如 `padding: '12px'`。数组按原有 CSS 顺序提供样式值。
- `density` 选择紧凑或宽松的内部留白。`comfortable` 的块方向留白为半个 `baseSpace` 加四分之一字号，行内方向为它的两倍。`compact` 各减半。字号或基础尺度改变时，留白跟着变。脱流时仍保留内距。`density` 与 `padding` 二选一。
- `contentLayout` 负责子项之间的关系。用 `mode` 选择常用弹性布局，网格或动态布局用 `display` 和所需的轨道或方向。只传 `gap` 保留已有布局，间隙里的分隔线用 `rowRule` 或 `columnRule`。容器自身在父级中的 `align-self` 由宿主声明。
- `boundary` 可以单独指定某条边或某个角，例如 `borderInlineStart` 只设置行首边框。`outline.value` 接受整条轮廓，也可单独指定宽度、线型、颜色和偏移。
- `material('frostedAcrylic')` 使用默认配方。对象用 `name` 指定一种材质。透光染色使用宿主背景图层，颗粒与高光占用 `::before` 和 `::after`，圆角继承宿主。`paint` 仍可设置底色，完全不透明的底色会遮住后方景物。[天气面板](../../src/style-system/pieces/mixins/surface-material/frostedAcrylic.example.style.ts) 分别调整圆角和材质参数。

## 只让底色透光，还是让整个元素淡化

`paint` 掌管前景色（`fg`）和背景色（`bg`）。颜色的 `alpha` 只影响使用该颜色的部分。`elevation` 掌管视觉层次，`shadow` 表现高度，`opacity` 作用于元素连同子内容和阴影合成后的整体。

```ts
// 底色半透明，文字保持实色。
rules('.Note', paint({ fg: '#222', bg: { base: 'white', alpha: 0.5 } }))

// 文字、背景和阴影一起淡化。
rules('.Preview', [
  elevation({ shadow: 'raised', opacity: 0.5 }),
  paint({ fg: '#222', bg: 'white' }),
])
```

只设置整体不透明度时用 `elevation({ opacity: 0.5 })`，已有阴影保持不变。只设阴影可简写为 `elevation('raised')`。`subtle`、`raised`、`floating` 依次使用小、常规和大号主题阴影。也可直接指定阴影或使用 `none`。

## 效果与交互分开使用

`clickable()` 默认只设置普通和禁用光标，其余反馈按需选择。例如使用 `aria-disabled` 的命令入口可以用光标和淡化一起提示“这项操作不可用”。选命令时还要避免误选文字。

```ts
const ariaDisabled = conditionToken(stateCondition('&[aria-disabled="true"]'), 'ariaDisabled')

clickable({
  cursor: atom('pointer', { ariaDisabled: 'not-allowed' }),
  opacity: atom(1, { ariaDisabled: 0.55 }),
  userSelect: 'none',
})
```

[Button 样式](../../src/components/kits/Button/Button.style.ts) 的不透明度还要表达按钮的强调程度，因此和阴影一起交给 `elevation`。此时 `clickable` 省略 `opacity`，只设置光标、文字选择、按压位移、过渡和焦点轮廓。[Button 组件](../../src/components/kits/Button/Button.tsx) 通过同名 Plugin 接入点击和键盘行为。

当子元素需要跟随宿主的状态时，用 `clickable({ address: '.Action', press: true, focusColor: 'currentColor' })` 指定内建光标、按压和焦点反馈的状态来源。自定义的 `cursor`、`opacity` 和 `userSelect` 直接在使用处生效。传入 `cursor` 时也要自己指定禁用光标。

[Heading](../../src/components/kits/Heading/Heading.style.ts) 的承载区用 `size` 预留宽度，文字用 `shrinkableText` 在溢出时显示省略号。两处的 `min-width` 共用普通 Token `shrinkableTextMinWidth`。外层可以[为整个区域选择保留宽度](Token使用方法.md#普通-token-也可以按区域取值)，无需分别配置两处，也不会给承载区加上文字截断效果。

## 同一片空白由谁决定

| 观察到的关系 | 负责者 | 判断依据 |
| --- | --- | --- |
| 文字离高亮边缘多远 | 接收点击的宿主选择内距 | 菜单项宿主同时承载留白和高亮，点击这片空白应命中这一行 |
| 高亮离卡片边缘多远 | Card 复用的 Board | 这片空白属于整张面板，移入时不会选中某一项 |
| 图标与名称、两组操作之间相隔多远 | 各自的共同布局 | 间距取决于内容间的关系 |
| 普通文档流里一个独立对象与上下文的距离 | 对象自身的样式 | 通过 [space 的 margin](组件的Margin与Gap.md) 选择距离，由 Flex 或 Grid 排列时把间距交回父布局 |
| 浮层与触发按钮之间的距离 | Popover | 随锚点和展开方向改变 |

因此，内距、外距、背景、边界、圆角和阴影都可能参与同一个效果。只在实现该效果需要时选用。全局的 [`baseSpace` 与 `baseMargin`](../../src/style-system/pieces/tokens/space.ts) 提供尺度，具体关系决定谁消费它。一个操作行无需背负一张卡片的阴影，普通卡片也无需知道菜单的操作分组。

扩展时参阅[样式系统命名](../../src/style-system/docs/样式系统命名.md)和[样式文件写法](样式文件写法.md)。每个 Mixin 用独立同名文件。基础维度放在 `base/`，具体效果放在 `effects/`。
