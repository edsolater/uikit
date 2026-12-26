# Style System API 参考

样式入口 `@edsolater/uikit/style-system` 提供值组合、变量、规则登记和 CSS 提交。完整对象定义见 [Token 设计](Token设计.md)。

## 对象与用途

| 对象                 | 用来表达什么                                                | 负责行为                                                  |
| -------------------- | ----------------------------------------------------------- | --------------------------------------------------------- |
| Atom                 | 带条件或状态、直接在使用处展开的样式值 | [创建 Atom](#创建-atom) |
| Token                | 可独立引用、修改和覆盖的 CSS 变量                            | [Token 的创建与复用](behaviors/Token的创建与复用.md)      |
| State                | 可单独复用或直接写进 Atom 或 Token 的状态取值规则                   | [states 与条件选择](behaviors/states与条件选择.md)        |
| Key、Declaration     | CSS 属性目标与内容的配对                                    | [规则登记和撤销](behaviors/rule与rules的登记和撤销.md)    |
| Condition            | 选择作用位置和环境条件                                      | [CSS 作用域与层叠](behaviors/CSS作用域与层叠.md)          |
| StateCondition       | 当前主体的分类或状态条件，可直接复用                        | [主体状态条件](主体状态条件.md)                           |
| `JSSValue`           | 计算、格式化或资源等提供样式内容能力的对象                   | [Token 与表达式](behaviors/Token与表达式.md)              |
| modify               | 在指定位置或条件下修改同一个 Token                          | [定义组合与 modify](behaviors/Token的定义组合与modify.md) |
| Mixin                | 布局、文字、边界等完整效果                                  | [规则登记和撤销](behaviors/rule与rules的登记和撤销.md)    |
| rule、rules、CSSRoot | 登记、更新、撤销、读取与提交                                | [编译与挂载](behaviors/Compile与挂载.md)                  |

`JSSValuable` 是普通声明、运算和状态接收的公共输入类型，包含字符串、数字、`JSSValue`、返回 `JSSValuable` 的生产器和 `undefined`。`JSSValue` 包括编译器直接识别的 `JSSAtom` 和提供依赖、输出、扫描或编译能力的对象，可交给声明或下一步计算。Token 也是 `JSSValue`，并具有变量身份，可以作为变量声明及 `modify` 的目标，还提供 `set` 用于实例覆盖。

`add(a: JSSValuable, b: JSSValuable): JSSValue` 允许直接传字符串、数字或 Token。对象输出可交给编译器解析。只读字面量时，可通过 `hasJSSContentOutput` 确认结果具有 `toCSSString` 方法，该方法仍可能返回 `undefined`。例如函数定义对象可以通过扫描发布定义，函数调用对象才输出调用文本。[内容工具公约](../pieces/functions/SPEC.md)

包入口的两个通用样式值类型为 `JSSValuable` 和 `JSSValue`，专用变量类型为 `Token`。原 `Expression` 和 `JSSContent` 类型已退出公开入口，扩展仍可使用 `createJSSContent`、`isJSSContent` 和 `JSSContentProtocol`。[当前接口与扩展协议](当前接口与扩展协议.md)

## 类名选择器

点开头的单个类名地址（如 `.is:scroll-area`）表达完整真实类名，冒号属于类名；地址入口将其转义为 CSS 类选择器。它可与层级地址及伪元素组合：

```ts
rules(['@layer is', '.is:scroll-area', '&::-webkit-scrollbar-track'], {
  background: 'transparent',
})
```

伪类或伪元素应写在独立地址层，例如 `['.Item', '&:hover']`；需要完整原始 CSS 时使用 `condition('.Item:hover')`。复合 CSS 地址保留原样；地址归一不依赖浏览器 DOM，可在 Node 和 Bun 中使用。

## 创建 Atom

`atom(value, state?)` 返回 `JSSAtom`。和 Token 一样，Atom 属于 `JSSValue`，可以直接赋给属性，也能参与计算。Atom 在每个使用位置展开，自己不生成 CSS 变量。

```ts
const opacity = atom('omit', {
  disabled: atom(0.5, { hover: 0.7, plain: 'omit' }),
})

rules('.Button', { opacity })
```

只有处于禁用状态时，Button 才从这里取得透明度。禁用时默认取 0.5，悬停取 0.7。命中 `plain` 时整条声明省略，其他 CSS 继续参与层叠。状态项为 `undefined` 时等同于缺键，保留先前同条件的值。状态回调返回 `undefined` 时跳过该分支。状态值或回调结果为 `'omit'` 时，条件必须是可排除的主体选择器。

Atom 的第二项直接传状态表，Token 在配置的 `state` 中传入同样的状态表。常用条件直接写 `hover`、`disabled` 等快捷名。临时条件直接写 `&[data-ready]`、`@media print` 等 CSS 条件。需要复用时定义 `const isReady = stateCondition('&[data-ready]')`，用 `[isReady]` 作为键。未知快捷名在创建时报告错误。Atom 和 Token 还接受条目、Map 及其组合，状态回调接收基础值。

如果 Atom 的默认值是 `() => '4px'`，状态回调收到 `'4px'`。同一条声明中的多个分支共享本次编译读取的值。交换乘法操作数不会多调用生产器。重新编译时会重新读取。

`multiply(atom('omit', { hover: size }), 2)` 只在悬停时输出整个乘积。把 Atom 作为 Token 的基础值时，条件作用在变量声明上。

`space({ margin: atom(0.5, { hover: '2rem', plain: 'omit' }) })` 在流内默认使用半倍 `baseMargin`，悬停时用 `2rem`，轻量外观下让位。直接将属性值设为 `'omit'` 时跳过该声明，在可拆分的间距序列中只跳过对应方向。CSS 文本和格式化数据保留原值，例如 `content: '"omit"'` 显示文字。

## 创建 Token

```ts
token(value, name)
token(value)
token(value, {
  name: 'name',
  state: { hover: base => multiply(base, 2), active: 4 },
})
```

第一个参数是基础内容，第二个参数是配置；普通对象和数组原样作为数据，即使含有 default、hover 等字段也不解析为配置。归一后的字段及缺省规则见 [Token 设计](Token设计.md#argument-parser-的统一结果)。

条件键可以是快捷名、直接写的 CSS 条件或用 `stateCondition()` 定义的变量。支持对象、Map、单个条件条目及其嵌套组合。

```ts
const buttonColorSource = buttonToken(brandColor, {
  state: [interactiveColorStates({ chromaResponse: 1 }), { danger: badColor }],
})
```

`StateCondition` 扩展 `Condition`。直接作为条目或 Map 的条件时保留状态对象。用 `[isHovered]` 作对象键时，`Symbol.toPrimitive` 返回 `header`，此时只传递选择器文本。快捷名由 `stateConditionRegistry` 解析，相同 `header` 保留首次位置并采用最后一项。

```ts
const isCompact = stateCondition('&[data-density="compact"]')
const spacing = token('8px', {
  address: '.Panel',
  state: [
    [isCompact, '4px'],
    ['hover', '6px'],
  ],
})
```

hover/active 字符串与对应条件均只判断交互状态，禁用条件独立匹配。不同属性的反馈共同生效，同一属性按原 CSS 特异度和定义顺序层叠。组件 state 优先简写，rules 地址可传 stateConditionRegistry 中的条件。

```ts
const source = token('2px', { name: 'source-spacing' })
const target = token(source, { name: 'target-spacing' })
```

token(source, options) 创建独立 Token，继承直接传入的 source 的 address、state、registration 和生命周期配置；default 默认引用 source。名称由新定义自身提供，不继承来源名称。追加配置覆盖顶层字段，显式 undefined 清除对应配置；default 可覆盖为不同类型。state 按条件合并：同 header 后值覆盖且保留原位置，新条件追加；state: {} 不删除已有状态条目，state: undefined 清空整份状态，来源不变。

```ts
const panelSpace = token(baseSpace, {
  name: 'panel-space',
  address: '.Panel',
})
```

一组定义共享名称前缀与固定位置时，用 createNewTokenGenerator 预设共性：

```ts
const panelToken = createNewTokenGenerator({
  prefixName: 'panel',
  address: panelConditionPath,
})
const panelSurface = panelToken(surfaceColor, { state: { hover: paperColor } })
const panelSpace = panelToken(baseSpace)
```

需要定位的公共控制点可提供语义名称，匿名变量由系统分配稳定名称。名称不含 CSS 双连字符。[命名约定](样式系统命名.md#token-的语义名称与自动名称)

生成器只提供统一前缀与定义地址，调用处不能传名称字符串或指定 `name`、`address`。`buttonToken(source)` 和 `buttonToken('red')` 均得到各自唯一的 `button-<自动标识>`，不拼接来源名称。地址未配置时随消费位置发布，不继承来源地址。对应行为见 [Token 的创建与复用](behaviors/Token的创建与复用.md#显式名称与自动名称)。

JS 变量名服务源码阅读；Token 的语义 name 或生成器前缀同时为 CSS 调试提供用途锚点。

已有 Token 直接传入，state 软合并业务差异；生产函数用于延迟计算或消费时读取数据等明确目的，不作为规避继承的写法。继承不复制运行身份、自动名称或隐藏的输出方法，详细规则见 [Token 设计](Token设计.md#产生-token-的函数)。

## 定义组合与修改

计算可直接返回 `JSSValue`。需要基于现有定义建立独立变量的函数，可以读取 `default`、`state` 等信息并调用 `token()`。

```ts
const doubled = base => token(multiply(base, 2))
const amount = doubled(4)
```

modify 则表达对目标 Token 的条件修改，沿用当前条件声明形式：

```ts
rules(
  ['.Item', '&[data-large]'],
  [
    modify(amount, {
      type: 'expression',
      detail: current => multiply(current, 2),
    }),
  ],
)
```

`modify` 使用目标 Token 自己的 CSS 名称。`ExpressionModification` 的配方收到当前 `JSSValue`，可以返回任何 `JSSValuable`。

## 基础 Mixin 和具体效果

[能力索引](../../../docs/style/Mixin设计.md#mixin-能力索引)列出各入口表达的印象与常用组合。`space` 的 `margin` 只设置流内块方向外距，数字表示 `baseMargin` 的倍率。`padding` 的单个数字或单边数字表示 `baseSpace` 的倍率，数组各项按原值使用。具体长度直接使用。用 `boundary` 设置圆角。材质可以只写名称，或在同一对象中给出 name 和配方参数。

```ts
rules('.Panel', [
  space({ margin: 1, density: 'comfortable' }),
  boundary({ radius: '12px' }),
  material({ name: 'frostedAcrylic', blur: atom('16px', { hover: '24px' }) }),
])
```

`clickable()` 默认只设置普通光标 `pointer` 和禁用光标 `not-allowed`。可用 `opacity` 表达操作状态的整体淡化，`userSelect` 控制文字选择，`focusColor`、`press`、`transition` 分别启用焦点轮廓、按压位移和过渡。指定 `address` 时，默认光标及启用的按压、焦点反馈由指定宿主通过 Token 发布。自定义 `cursor`、`opacity`、`userSelect` 直接使用传入的值。见[菜单项与按钮的组合示例](../../../docs/style/Mixin设计.md#效果与交互分开使用)。

`shrinkableText` 让单行文字在宽度不足时显示省略号。最小宽度取自普通 Token `shrinkableTextMinWidth`，默认 `1.5em`。祖先可用 `[shrinkableTextMinWidth, '3em']` 指定本区域的保留宽度。承载区只需预留空间时用 `size({ minWidth: shrinkableTextMinWidth })`。见[普通 Token 也可以按区域取值](../../../docs/style/Token使用方法.md#普通-token-也可以按区域取值)。

## 独立颜色与着色声明

`color(input)` 保留直接输入的类型和值，例如 `color('red')` 保留字面量，传入已有 Token 则返回同一对象。输入为 `ColorDescription` 时，`oklch` 解释描述并返回 `JSSValue`。`ColorInput` 包含 `JSSValuable` 与 `ColorDescription`。

第二项显式传入名称字符串或 `TokenOptions` 时，结果为独立 Token，例如 `color('red', 'accent-color')` 或 `color({ base: brandColor, alpha: 0.8 }, { name: 'accent-color', state: { hover: 'blue' } })`。已有 Token 带配置时按 `token(source, options)` 继承和覆盖定义。来源描述也可用 `oklch(description, options)` 创建变量，配置中的 `dependencies` 和 `toCSSString` 可指定自定义输出。`oklch(source, changes)` 的第二项是通道调整，结果为 `JSSValue`。

```ts
const boundaryColor = color({
  base: buttonColorSource,
  alpha: current => multiply(current, 0.44),
})

rules('.Panel', [
  boundary({ borderColor: boundaryColor }),
  paint({
    bg: { base: surfaceColor, alpha: 0.8 },
    fg: contentColor,
  }),
])
```

`paint({ fg?, bg? })` 分别设置前景色与背景色。两项都接受 `ColorInput`，内部复用 `color`。省略的项不产生声明。示例中的 `alpha` 只改变底色。

`elevation({ shadow?, opacity? })` 设置阴影与整体不透明度。`elevation({ opacity: 0.8 })` 让元素、内容和阴影一起淡化，保留原来的阴影设置。`elevation('raised')` 是 `elevation({ shadow: 'raised' })` 的简写。

## 混色与颜色调整

`colorMix` 接受直接颜色、`[color, weight]` 元组和具名的 `{ color, weight? }`。
`weight` 使用零至一比例，省略时采用 CSS 默认比例。

```ts
colorMix(
  {
    color: { base: buttonColorSource, alpha: 0.14 },
    weight: 0.18,
  },
  surfaceColor,
)
```

`color` 可以直接引用颜色，也可以用 `{ base, lightness?, chroma?, hue?, alpha? }`
描述来源及 OKLCH 通道变化。样式值可直接设置通道，回调接收当前通道表达式，
例如 `alpha: (current) => multiply(current, 0.14)` 表示将来源透明度乘以 0.14。
省略的通道保留来源值，调整完成后再按权重参与混色；混色空间仍为 Oklab。
来源、通道和权重中的 Token 引用保留到 CSS，继续响应状态与局部覆盖。

## 变量发布与资源

Token 在消费时提供变量引用，匿名实例按需取得稳定名称。显式 `address` 固定基础和状态的发布位置，省略时随各实际消费地址发布。全局材料可指定 `:root`。没有默认值的 Token 可由外部写入。

`onFirstScan` 可以提供包含 `modify` 的附加规则。编译处理这些规则，并按声明顺序应用修改。`compileWaveIndex` 限制内容最早可处理的波次。

`animationName(name, frames)` 提供按需激活的帧资源。`animationValue(parts)` 返回用于动画简写的 `JSSValue`，保存各项的值依赖。`cssFunction` 创建的函数接收 `JSSValuable` 实参并返回 `JSSValue`，实际消费其依赖时才发布函数定义。

`onScan(context, ast)` 提供每次实际访问的声明 Path、键、角色、源 Rules 和通用 AST Controller。尺寸 Token `sw`、`sh`、`pw`、`ph` 从样式入口公开。用法见 [相对于元素尺寸的长度](../../../docs/style/Token使用方法.md#相对于元素尺寸的长度)。

registration 提供 syntax、inherits 及可选 initialValue，分别对应 CSS @property 的语法、继承和注册初始值。initialValue 不从 default 自动推断。

## 登记、读取与提交

`rules(path, declarations)` 登记属性和效果。输入支持普通对象、单个 `[属性或 Key, 内容]` 及嵌套数组或标准 Iterable，按顺序自动完成声明。声明的 `RuleValue` 接收 `JSSValuable` 或嵌套 `Rules`。对象键使用 CSS 原名，Key 通过二元组保留身份。用作内容的 Token 按自身 `default`、`state` 和 `address` 自动建立定义。

Token 的条件变化在自身 state 中表达；独立配置用新 Token，并在具体属性中明确消费，不自动替换旧引用。`[token, value]` 与 `[token, undefined]` 和手动 declare 等价（entry 隐式经过 declare），写法本身是正常入口；风险在于取值归属：取值完全由自身 default、state、address 确定的 Token 被外部重新赋值会遮蔽状态与其它消费，环境值的提供方声明则属于正常用法。modify 的表达式加工及 Mixin 结果仍可作为输入，集合空项和普通属性 undefined 不输出。

compileCSS() 读取全局登记并返回 CSS 文本；compileRules(rules) 编译显式材料；cssRoot.mount() 提交到宿主提供的 style#css-root。规则句柄只更新或撤销自己的登记；需要页面更新时重新提交。失败构建不应提交半份结果。

低层 AST 编辑与资源生命周期见 [接口与扩展协议](当前接口与扩展协议.md)。
