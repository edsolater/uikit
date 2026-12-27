# Token 使用方法

Token 用独立的 CSS 变量承载样式值或环境信息，可以在指定位置发布，供其他声明引用、组合或覆盖。写组件样式时，先按[值的选择与声明](样式文件写法.md#值的选择与声明)判断是否需要这个变量。

```mermaid
flowchart LR
  Value[固定值或计算结果] -->|直接使用| Declaration[属性声明]
  Atom[atom 或 Token 调用] -->|构造普通值表达式| Value
  Token[单独声明的 Token] -->|引用 CSS 变量| Declaration
  Declaration --> Compiler[Style System 编译器]
  Compiler --> CSS[浏览器消费的 CSS]
```

## 什么时候使用 Token

**先看已有 Token 能否直接使用。** 只在当前位置选值可直接调用 Token 或写 `atom()`。需要独立修改时再用 `token()` 建立控制点。

以下情况有理由创建独立的 Token。

- **需要独立的作用域。** 例如 `baseOpacity` 在 `:root` 发布。Select 需要在控件自身响应禁用状态，可以从它派生 `selectOpacity`，将定义地址设在 Select 上。
- **需要让后代感知所处的环境。** 例如 Text 用 `contextDisplay` 告诉后代这里是行内排版环境。见 [Context Token](#context-token)。
- **需要对外提供。** 例如组件的基础间距需要交给外部读取、组合或覆盖，由组件提供明确的值入口。
- **需要复用。** 多处依赖同一份设计决定时，共用负责该值的 Token。例如控件边框和焦点轮廓都以 `baseBorderWidth` 为线宽基准，基准改变时两处一起跟随。两处碰巧都是 `8px`，如果含义和维护归属各自独立，就各自定义。

固定值和计算结果可以直接交给声明或下一步计算。这两类入口都接受 `JSSValuable`，包括字符串、数字、`undefined`、延迟生产器和 `JSSValue` 对象。复杂表达式可以先命名，再按用途决定是否需要独立的 CSS 变量。

## 给值命名并交给声明消费

**用 `const` 单独声明 Token，禁止在使用处内联调用 `token()` 或 Token 生成器。** 通过这个变量可以引用 Token 对象，或调用它的 `set` 方法。`name` 用于生成 CSS 变量名和登记 State 键。省略时系统在创建时分配名称。CSS 变量被消费时才发布。

这里指定固定名称，便于对照下面的编译输出。

```ts
import { add, contentLayout, multiply, rules, space, token } from '@edsolater/uikit/style-system'

const gap = token('8px', 'gap')
const paddedGap = add(gap, '4px')
const doubled = multiply(paddedGap, 2)
const adjustableGap = token(doubled, 'adjustable-gap')

rules('.Card', [
  space({ padding: doubled }),
  contentLayout({ gap: adjustableGap }),
  { margin: '8px' },
])
```

`margin` 直接输出 `8px`。`padding` 在 `.Card` 读取 `--gap`，加上 `4px` 再乘以 `2`。`gap` 通过 `var(--adjustable-gap)` 取得同一个计算结果，可单独覆盖。

组件独有、具有稳定视觉含义且可由外部独立控制的量，应先独立命名并导出，再在属性消费处统一引用。Button 的 gap、两向 padding、字重等即使只消费一次，也各有独立的控制意义。外部读取、引用和组合也属于使用这些控制点。[样式书写的一些权衡建议](../../src/style-system/docs/样式书写的一些权衡建议.md)

源码中的变量名在同一逻辑链中保留共同的语义，例如 `buttonColorSource`、`buttonSurfaceColor`、`buttonContentColor`。公共基础材料以自身的作用命名，例如 `baseSpace` 和 `baseBorderWidth`。命名细节见 [样式系统命名](../../src/style-system/docs/样式系统命名.md)。

显式 `name` 是 Token 的语义名称，也是可以直接写在实例声明里的快捷键。省略时系统自动分配名称。生成器可用 `prefixName` 统一命名。通过对象引用同一个 Token 不影响它的名称。

以共享材料 `surfaceStrength` 为例，以下摘录展示它的定义。使用时导入现有材料，不要再次注册同名 Token。

```ts
export const surfaceStrength = token(0.18, {
  name: 'surface-strength',
  state: {
    hover: base => multiply(base, 0.28 / 0.18),
    active: base => multiply(base, 0.38 / 0.18),
  },
})
```

计算时直接写 `multiply(surfaceStrength, 2)`。提供实例值时写 `declareTokenStyles({ 'surface-strength': 0.3 })`，与 `declareTokenStyles({ [surfaceStrength]: 0.3 })` 等价。

组件也可以给自己的控制点命名。

```ts
const button = ['@layer uikit', '.Button']
export const buttonContentColor = token(contentColor, {
  name: 'button-content-color',
  address: button,
})
rules(button, [paint({ fg: buttonContentColor })])
```

`token()` 第一个参数是基础内容，第二个参数提供名称、状态和定义位置等配置。显式 `address` 固定定义位置，省略时，编译器按实际消费位置发布需要的变量声明。全局共享材料显式指定 `:root`。表达式显式定义在祖先时，后代继承祖先计算出的值。具体输出见 [Token 的定义与消费](../../src/style-system/docs/Token定义与消费.md)。

## 相对于元素尺寸的长度

在组件的 `.style.ts` 中，从 `@edsolater/uikit/style-system` 引入尺寸 Token 和计算函数。

```ts
import { multiply, rules, sw } from '@edsolater/uikit/style-system'

rules('.Button', { 'margin-left': multiply(3, sw) })
```

| Token | 一个单位对应的长度 |
| --- | --- |
| `sw` / `sh` | 自身边框盒的物理宽度／高度的 1% |
| `pw` / `ph` | 直接父元素边框盒的物理宽度／高度的 1% |

边框盒包含内边距和边框。横排和竖排都按物理方向读取宽高。示例中，按钮宽 400px 时左外边距为 12px，变为 500px 时为 15px。JSS 按实际用到的尺寸启用观察，实例也可以在 `Token.set` 的样式材料中使用这些单位，无需额外提供 ref。

实例材料会在使用尺寸的内联字段的 `var()` 中保留来源注释。直接通过 `element.style` 替换该字段时，浏览器在下一次 DOM 变动通知中更新观察关系。需要恢复时保存并写回原有字段值，包括注释。

每组变量在取得测量前保持未定义，测得零时为 `0px`。`--sw`、`--sh`、`--pw`、`--ph` 由尺寸 Token 管理，使用者在表达式中引用 Token。用尺寸比例计算会反过来改变同一测量尺寸的属性时，布局可能反复变化。例如，自适应宽度的元素使用自身宽度的一部分作为内边距时，应先确定该宽度由谁提供。尺寸单位适用于文档中的普通 HTML 元素盒，伪元素和多分片盒没有独立的尺寸单位。

## Context Token

**先问当前元素或后代需要知道什么。** 用 Context Token 描述环境，用普通 Token 表达具体样式值。两者都用 `token()`。在声明旁说明环境的含义、值域、默认值和生效位置。区别见 [Token 设计](../../src/style-system/docs/Token设计.md#context-token-的环境作用)。

### 什么时候使用

| 需求 | 写法 |
| --- | --- |
| 后代需要知道自己是否处于禁用环境 | 用 Context Token 表达这片区域的禁用状态 |
| 多处样式共用禁用时的不透明度 | 用普通 Token 表达这份不透明度 |
| 根据禁用环境选择光标 | 调用 `contextDisabled('not-allowed', 'pointer')` |
| 正文字体等属性按 CSS 自然继承就符合预期 | 直接继承 |

例如 Button 在禁用时显示禁止光标。动作是否可执行由原生 `disabled` 和组件交互决定。后代直接读取 `contextDisabled` 时，浏览器在后代自身判断 `:disabled`。需要沿用按钮已经算好的透明度时，读取按钮的透明度控制点。

### 谁提供，谁采用

现有的 [contextDisplay](../../src/style-system/pieces/tokens/context.ts) 用显示方式表达所在区域的排版建议。Text 希望图标能跟文字排在一起。Icon 选择采纳这份建议。

```ts
rules('.Text', [contextDisplay, 'inline-block'])
rules('.Icon', { display: contextDisplay })
```

第一行在 Text 上声明 `--context-display: inline-block`，不改变 Text 自身的 `display`。第二行在 Icon 上生成 `display: var(--context-display)`。如果中间嵌入 Grid，Grid 提供的 `block` 就会在它的子树内生效。其他分支继续沿用 Text 的选择。

### 默认值为什么放在根上

```ts
export const contextDisplay = token('block', {
  name: 'context-display',
  address: ':root',
})
```

编译器按需在 `:root` 发布默认值。没有局部提供方时，Icon 取得 `block`。省略 `address` 会让每个消费位置重新声明默认值，遮住继承来的选择。`inline-block` 恰好可以直接用于 `display`，其他后代仍可忽略这份建议。

## 普通 Token 也可以按区域取值

`baseSpace` 表达间距，`shrinkableTextMinWidth` 表达最小宽度。即使由祖先赋值、后代继承，它们仍是普通 Token。例如，一个阅读区希望标题收缩时至少保留 `3em`。

```ts
import { rules, shrinkableText, shrinkableTextMinWidth, size } from '@edsolater/uikit/style-system'

rules('.ReadingPane', [shrinkableTextMinWidth, '3em'])
rules('.TitleRegion', size({ minWidth: shrinkableTextMinWidth }))
rules('.Title', shrinkableText)
```

当 `.TitleRegion` 和 `.Title` 都位于 `.ReadingPane` 内，两条 `min-width` 声明都取得 `3em`，分别按自身字号计算。区域外默认保留 `1.5em`。内层区域可以另给一个值，移除后自动恢复外层选择。没有引用该 Token 的文字不受这条宽度约定影响。

## 引用与坍缩

**引用 Token 取得变量值，调用 Token 描述怎样根据这个值选择结果。** 例如热度是 0.4，间距可以连续缩放到原来的 40%，颜色也可以按 0.5 这条界线分成两档。只有第二种用法发生了坍缩。

[Button.style.ts](../../src/components/kits/Button/Button.style.ts) 定义自己的 `loading` 与 `appearance`。下面摘取两个定义，再举一个热度环境的例子。每个名称只定义一次。

```ts
// 当前动作是否正在等待结果。1 表示等待，0 表示空闲。
const loading = token(0, { name: 'loading', address: buttonAddress })

// 当前区域建议的外观。没有局部选择时采用轮廓。
const appearance = token(buttonMapping.appearance.undefined, {
  name: 'appearance',
  address: buttonAddress,
  cases: ['filled', 'outlined', 'plain'],
})

// 当前区域的热度。提供方用 0 到 1 表达从冷到热，默认取 0。
const contextHotness = token(0, {
  name: 'hotness',
  address: ':root',
  cases: { cold: '<0.3', hot: '>=0.7' },
})
```

### 创建和调用的参数

| 写法 | 参数与结果 |
| --- | --- |
| `token(base, options?)` | 创建独立变量。`base` 是基础材料，第二项可写名称字符串或配置对象。`name` 给变量命名，`address` 指定定义位置，`cases` 给分支命名，`state` 用例外改变基础值。 |
| `multiply(contextHotness, baseSpace)` | 直接使用 `var(--hotness)` 参与计算，不调用 Token。 |
| `loading('progress', 'pointer')` | 第一项是匹配 `1` 时的结果，等价于 `{ 1: 'progress' }`。第二项是未命中时的结果。`0.4` 不算真。 |
| `appearance({ plain: 0 }, '999px')` | 第一项是条件到样式值的映射。普通键精确匹配，`plain` 时返回 `0`。 |
| `contextHotness({ '<0.5': 'blue' }, 'red')` | 比较键按数值选分支。`0.4` 取蓝色，恰好 `0.5` 取红色。 |

调用已有 Token 得到普通样式表达式，可直接用于属性、参与计算或交给另一个 `token()`。分支结果和可选的第二项 `fallback` 都接受样式值，包括 `0`、其他 Token 和计算结果。省略 `fallback` 时 CSS 没有 `else`。没有分支命中时，浏览器不会退回被层叠覆盖的上一条声明。要恢复同层中优先级较低的声明，可在属性值的分支中使用 `revert-rule`。Button 用它在 `plain` 时让出间距和最小高度。

### 连续数值怎样分段

```ts
rules('.Heat', [contextHotness, 0.4])
rules('.Heat', {
  margin: multiply(contextHotness, baseSpace),
  color: contextHotness({ '<0.3': 'blue', '<0.7': 'orange' }, 'red'),
})
```

颜色声明输出如下。

```css
color: if(
  style(--hotness < 0.3): blue;
  style(--hotness < 0.7): orange;
  else: red
);
```

比较键支持 `<`、`<=`、`>`、`>=`。两侧要能计算为同类数值。浏览器按输出顺序取第一个命中的分支，因此 `0.2` 虽然也小于 `0.7`，仍取蓝色。`0.3` 和 `0.4` 取橙色，`0.7` 起取红色。这里的 `0.4` 若改用上表的两档规则，就会取蓝色。同一份热度可以有多种解释。

### 用 Name 和 cases 简写 State

`name` 已经给整个 Token 提供了快捷键。`loading` 直接调用 `loading`，无需再声明一个匹配 `1` 的 case。`cases` 只给常用条件起名。

| 配置 | 用在 State 中 | 等义的完整写法 |
| --- | --- | --- |
| `name: 'loading'` | `{ loading: 'progress' }` | `{ [loading]: 'progress' }` |
| `cases: ['plain']` | `{ plain: 0 }` | `{ [appearance]: { plain: 0 } }` |
| `cases: { hot: '>=0.7' }` | `{ hot: 'red' }` | `{ [contextHotness]: { '>=0.7': 'red' } }` |

数组让分支名与匹配值相同。对象从快捷键映射到条件，也可以写 `{ normalSize: 'normal' }`。只登记常用分支，未命名的值仍能直接匹配。`cases` 不限制取值，也不会自动改变任何样式。

```ts
export const buttonRadius = buttonToken('999px', { state: { plain: 0 } })
const cursor = atom('pointer', { loading: 'progress', disabled: 'not-allowed' })
const heatColor = atom('orange', { cold: 'blue', hot: 'red' })
```

Button 在样式文件内定义外观和加载环境，共享尺寸和强调定义来自样式入口。字符串键需要来源模块先执行。未登记的名称会在构造时给出警告并跳过，后续加载来源不会补上这条变化。`[loading]` 通过 `Symbol.toPrimitive` 得到 `loading`，与同名字面量共用一次查找。完整 Name 与分支名共用一个名称空间，重复注册立即抛错。不同区域给同一 Token 赋值不会重新注册。

**区分两种顺序。** 一次调用的映射按 JavaScript 的键枚举顺序输出，先命中者优先。`state` 和 `atom` 的外层键依次把前一个结果作为兜底，后命中者优先。因此上例同时加载和禁用时，光标取 `not-allowed`。同一组有重叠的阈值宜放在一次调用里。整数索引键会先于普通字符串键枚举，混写时要留意顺序。

## 浏览器提供的状态

直接写 `hover`、`active`、`focused`、`focusWithin` 或 `focusVisible`。各自按当前目标匹配 `:hover`、`:active`、`:focus`、`:focus-within` 和 `:focus-visible`。旧快捷键 `focus` 继续表示可见焦点。默认值为 0，匹配时为 1。

```ts
const surface = token('white', { address: '.Panel', state: { hover: 'blue' } })
rules('.Panel', { backgroundColor: surface })
rules('.Panel > span', { color: hover('red', 'black') })
```

指针在面板空白处时，面板变蓝，文字仍为黑色。子元素直接调用 `hover` 会在自己位置判断。引用固定在面板上的 `surface` 则沿用面板的结果。自定义条件可用 `conditionToken(isHovered, 'over')` 创建普通 Token。详见[主体状态条件](../../src/style-system/docs/主体状态条件.md)。

## 状态与定义组合

同一个词在不同环境中可以表示不同含义。Board 的材质 `soft` 与共享的弱强调各自独立。用完整名称下的枚举映射区分它们。

```ts
const boardMaterial = token('normal', { name: 'board-material', address: '.Board' })
const shadow = atom(baseShadow, { 'board-material': { soft: baseShadowSmall } })
```

[Board](../../src/components/kits/Board/Board.tsx) 在根节点将 `selectedVariants.variant` 直接交给 `board-material`。只写 `{ soft: baseShadowSmall }` 会读取共享强调，改变强调时也会改动阴影。

下面三种写法得到相同的光标值。

```ts
const waiting = token(0, { name: 'waiting', address: ':root' })
rules('.Pending', [waiting, 1])

waiting('progress', 'pointer')
atom('pointer', { [waiting]: 'progress' })
atom('pointer', { waiting: 'progress' })
```

普通样式值也能用作键。外层键选 Token，内层键按精确值或数值范围匹配。

```ts
const lineStyle = token('solid', 'line-style')
const lineWidth = token('1px', {
  state: { [lineStyle]: { double: '3px' } },
})
```

变化回调读取同一个基础值。构造完成后只保留表达式。需要复用配置时直接保存输入对象。已有 Token 作为 `token(source)` 的输入时，新定义通过变量引用取得来源结果。

## 覆盖当前实例或修改既有定义

在根 Piv 的 `style` 中用 `declareTokenStyles` 直接交付各字段的来源。下面摘取 Button 的外观、加载和禁用三项。外观直接传 Source，布尔状态用 Foundation 的 `source` 转换。

```tsx
style={declareTokenStyles({
  appearance: selectedVariants.appearance,
  loading: source(statusSources.loading, value => value ? 1 : 0),
  disabled: source(statusSources.disabled, value => value ? 1 : undefined),
})}
```

`declareTokenStyles` 把已注册的完整 Name 转换为 CSS 变量名。Piv 逐项读取来源。State 中的分支简写只用于选择结果，实例赋值要指明整个 Token。

未提供时按当地定义或继承取值。显式 0 会遮住外层的 1，例如空闲的 Button 在加载区域中仍提供 0。传 `undefined` 撤销此前的覆盖，恢复当地定义或继承。Button 解除禁用时用这一写法，让浏览器继续判断 `:disabled`，包括禁用的 fieldset。

通过组件样式配置调用 `Token.set`，可以为当前实例写入字符串、数字或样式材料。传 `undefined` 清除覆盖。样式规则消费同一 Token 即可读取覆盖值。[实例配置中的 set](../../src/style-system/docs/Token定义与消费.md#实例配置中的-set)

正常组件把缺省值、状态和定义地址写在负责这个值的位置，再把它交给属性消费。手动 `declare` 或 `[existingToken, value]` 会在原定义之外再加一个赋值位置，只用于有明确归属需要的场合；环境发布正是这种有明确归属的场合。独立的局部配置应有自己的定义和消费位置。

`modify` 在明确的位置或条件下修改同一个 Token。编译处理扫描期间附加的修改，再按声明次序生成修改链。各消费位置的最终值按 CSS 层叠确定。[定义组合与 modify](../../src/style-system/docs/behaviors/Token的定义组合与modify.md)
