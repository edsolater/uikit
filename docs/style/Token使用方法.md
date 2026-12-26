# Token 使用方法

Token 用独立的 CSS 变量承载样式值或环境信息，可以在指定位置发布，供其他声明引用、组合或覆盖。写组件样式时，先按[值的选择与声明](样式文件写法.md#值的选择与声明)判断是否需要这个变量。

```mermaid
flowchart LR
  Value[固定值或计算结果] -->|直接使用| Declaration[属性声明]
  Atom[Atom] -->|在使用处展开条件| Declaration
  Token[单独声明的 Token] -->|引用 CSS 变量| Declaration
  Declaration --> Compiler[Style System 编译器]
  Compiler --> CSS[浏览器消费的 CSS]
```

## 什么时候使用 Token

**先看已有 Token 能否直接使用。** 如果还需要按条件取值，先考虑 `atom()`。例如只在支持原生选择面板时改变 `appearance`，可以直接写 `atom('auto', { [isPickerSupported]: 'base-select' })`。Atom 在使用处展开条件，不单独发布 CSS 变量。

以下情况有理由创建独立的 Token。

- **需要独立的作用域。** 例如 `baseOpacity` 在 `:root` 发布。Select 需要在控件自身响应禁用状态，可以从它派生 `selectOpacity`，将定义地址设在 Select 上。
- **需要让后代感知所处的环境。** 例如 Text 用 `contextDisplay` 告诉后代这里是行内排版环境。见 [Context Token](#context-token)。
- **需要对外提供。** 例如组件的基础间距需要交给外部读取、组合或覆盖，由组件提供明确的值入口。
- **需要复用。** 多处依赖同一份设计决定时，共用负责该值的 Token。例如控件边框和焦点轮廓都以 `baseBorderWidth` 为线宽基准，基准改变时两处一起跟随。两处碰巧都是 `8px`，如果含义和维护归属各自独立，就各自定义。

固定值和计算结果可以直接交给声明或下一步计算。这两类入口都接受 `JSSValuable`，包括字符串、数字、`undefined`、延迟生产器和 `JSSValue` 对象。复杂表达式可以先命名，再按用途决定是否需要独立的 CSS 变量。

## 给值命名并交给声明消费

**用 `const` 单独声明 Token，禁止在使用处内联调用 `token()` 或 Token 生成器。** 通过这个变量可以引用 Token 对象，或调用它的 `set` 方法。`name` 只指定 CSS 变量名，无法代替 TypeScript 声明。省略 `name` 时系统按需分配稳定名称。CSS 变量被消费时才发布。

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

Token 名称在同一逻辑链中保留共同的语义，例如 `buttonColorSource`、`buttonSurfaceColor`、`buttonContentColor`。公共基础材料以自身的作用命名，例如 `baseSpace` 和 `baseBorderWidth`。命名细节见 [样式系统命名](../../src/style-system/docs/样式系统命名.md)。

公开控制点宜提供语义 `name`。生成器也可用语义 `prefixName` 统一命名。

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

**先问要告诉后代什么。** 要让后代知道自己处在什么环境里，用 Context Token。要给样式提供一个具体的值，用普通 Token。两者都用 `token()`，区别见 [Token 设计](../../src/style-system/docs/Token设计.md#context-token-的环境作用)。

### 什么时候使用

| 需求 | 写法 |
| --- | --- |
| 后代需要知道自己是否处于禁用环境 | 用 Context Token 表达这片区域的禁用状态 |
| 多处样式共用禁用时的不透明度 | 用普通 Token 表达这份不透明度 |
| 只根据当前元素自身是否禁用来选取光标 | 用已有条件和 Atom。需要独立变量时用 Token 的 `state` |
| 正文字体等属性按 CSS 自然继承就符合预期 | 直接继承 |

以禁用环境为例，假设一个区域告知后代“这里已禁用”。按钮的光标可以变为禁止操作，图标可以降低不透明度，说明文字可以保持原样。提供方只描述一次环境，各条样式分别决定自己的表现。这个例子说明职责分工，样式本身不负责阻止操作。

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

## 状态与定义组合

已经确定需要独立 Token 时，把它在各个状态下的取值写进 `state`。回调的 `base` 是该 Token 的基础值。

```ts
const feedback: TokenStateInput = {
  hover: base => multiply(base, 2),
  active: 4,
}
const strength = token(2, { address: button, state: feedback })
```

`state` 可以直接写入定义，也可以把同一组条件抽出复用。输入支持对象、Map、条件条目与嵌套集合，辅助函数优先返回对象或条件条目，由入口归一。同一条件后写的值覆盖前值，保留该条件第一次出现的位置。值为 `undefined` 的条目视为缺键，保留同条件的已有值。归一后的 `Token.state` 是 Map，可直接参与新的组合。

例如，按钮的整体不透明度需要独立调整时，可以保留一个可供其他声明引用的 Token。按钮禁用时，`'omit'` 让按钮上直接使用它的声明让位，其他主体仍可引用该变量。

```ts
const buttonOpacity = token(1, { state: { hover: 0.8, disabled: 'omit' } })
rules('.Button', elevation({ opacity: buttonOpacity }))
```

如果只需要当前按钮随状态变化，直接写 `elevation({ opacity: atom(1, { hover: 0.8, disabled: 'omit' }) })` 即可。

常用条件直接写 `hover`、`disabled` 等快捷名。临时条件直接写 `&[data-ready]`、`@media print` 等 CSS 条件。需要复用时定义 `const isReady = stateCondition('&[data-ready]')`，用 `[isReady]` 作为键。未知快捷名在创建时报告错误。 [主体状态条件](../../src/style-system/docs/主体状态条件.md)

直接把已有 Token 交给 `token()` 时，新定义继承来源的配置并引用其内容，名称由自身决定。追加 `state` 按条件合并。颜色或数值只需计算时，使用 `colorMix`、`oklch`、`add`、`multiply` 等表达式。新的独立用途则通过普通函数组合定义，返回新 Token。生产函数用于延迟求值等实际需要。

## 覆盖当前实例或修改既有定义

通过组件样式配置调用 `Token.set`，可以为当前实例写入字符串、数字或样式材料。传 `undefined` 清除覆盖。样式规则消费同一 Token 即可读取覆盖值。[实例配置中的 set](../../src/style-system/docs/Token定义与消费.md#实例配置中的-set)

正常组件把缺省值、状态和定义地址写在负责这个值的位置，再把它交给属性消费。手动 `declare` 或 `[existingToken, value]` 会在原定义之外再加一个赋值位置，只用于有明确归属需要的场合；环境发布正是这种有明确归属的场合。独立的局部配置应有自己的定义和消费位置。

`modify` 在明确的位置或条件下修改同一个 Token。编译处理扫描期间附加的修改，再按声明次序生成修改链。各消费位置的最终值按 CSS 层叠确定。[定义组合与 modify](../../src/style-system/docs/behaviors/Token的定义组合与modify.md)
