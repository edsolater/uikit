# Token 使用方法

固定值可直接用于声明或计算。`JSSValuable` 是这两类入口共用的输入类型，接受字符串、数字、`undefined`、延迟生产器和 `JSSValue` 对象。计算结果是 `JSSValue`，可以直接交给声明或下一步计算。需要独立引用、按状态设置或单独覆盖的 CSS 变量用 `token()` 创建。

```mermaid
flowchart LR
  Property[CSS 属性] --> Declaration[rules 中的声明]
  Input[JSSValuable] --> Declaration
  Input --> Calculation[计算]
  Calculation --> Value[JSSValue]
  Value --> Input
  Value -->|调用 token| Token[独立变量]
  Token --> Value
  Declaration --> Compiler[Style System 编译器]
  Compiler --> CSS[浏览器消费的 CSS]
```

## 什么时候使用 Token

先找有没有已经负责这份值的 Token。有就直接引用。需要单独定义时，判断这份值承担什么职责。

- **需要变化。** 例如控件边框颜色随焦点和校验状态变化，在同一份定义里写清各状态的取值。
- **需要对外提供。** 例如组件的基础间距需要交给外部读取、组合或覆盖，由组件提供明确的值入口。
- **需要复用。** 多处依赖同一份设计决定时，共用负责该值的 Token。例如控件边框和焦点轮廓都以 `baseBorderWidth` 为线宽基准，基准改变时两处一起跟随。两处碰巧都是 `8px`，如果含义和维护归属各自独立，就各自定义。

固定值可以直接写在声明里。纯系数和没有独立语义的中间算式可以留在表达式里。具有独立职责的 Source 阶段分别命名，便于在消费处看清每个值的来源。

## 给值命名并交给声明消费

每次调用 `token()` 都创建独立变量。`name` 给它一个便于调试的 CSS 名称。省略 `name` 也可以使用，系统会按需分配稳定名称。变量被消费时才发布。

```ts
import { add, multiply, rules, token } from '@edsolater/uikit/style-system'

const gap = token('8px', 'gap')
const paddedGap = add(gap, '4px')
const doubled = multiply(paddedGap, 2)
const adjustableGap = token(doubled, 'adjustable-gap')

rules('.Card', { margin: '8px', padding: doubled, gap: adjustableGap })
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
rules(button, [paint({ content: buttonContentColor })])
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

Context Token 不是新机制，是把具名 Token 当作环境值使用：提供方在祖先声明它，后代按 CSS 继承取得，也可以直接忽略。`contextDisplay` 就是这样一个普通 Token。

```ts
rules('.Text', [contextDisplay, 'inline-block'])
rules('.Icon', { display: contextDisplay })
```

第二行把 Token 直接交给 `display`，编译成 `display: var(--context-display);`；第一行只在提供方元素上声明 `--context-display: inline-block`，不设置它自身的 `display`。Text 和 Heading 提供行内块，Flex 和 Grid 为后代重设块级，内层提供者可以再次改变它。

提供方在自身规则用 Token 目标声明发布环境值，这是 Token 声明能力的正常用法；它成立的理由是这份取值本来就归属于各提供位置，不是外部对已有取值的重复覆盖。

默认值由 Token 自身声明，编译器在消费时按 root 地址发布：

```ts
export const contextDisplay = token('block', {
  name: 'context-display',
  address: ':root',
})
```

没有提供方时，后代从 root 取得 `block`。如果省略 `address`，定义会落在消费处并遮住祖先提供的值，因此环境 Token 需要显式发布在 root。

## 状态与定义组合

一份值随状态变化时，在它的 `state` 中写清差异。回调的 `base` 是该 Token 的基础值。

```ts
const feedback: TokenStateInput = {
  hover: base => multiply(base, 2),
  active: 4,
}
const strength = token(2, { address: button, state: feedback })
```

`state` 可以直接写入定义，也可以把同一组条件抽出复用。输入支持对象、Map、条件条目与嵌套集合，辅助函数优先返回对象或条件条目，由入口归一。同一条件后写的值覆盖前值，保留该条件第一次出现的位置。值为 `undefined` 的条目视为缺键，保留同条件的已有值。归一后的 `Token.state` 是 Map，可直接参与新的组合。

例如 `token(1, { state: { hover: 0.8, disabled: 'omit' } })` 在禁用时让同一主体的直接消费声明让位，其他主体仍可使用这个变量。只需在使用处展开值时，可直接写 `atom(1, { hover: 0.8, disabled: 'omit' })`。

常用条件直接写 `hover`、`disabled` 等快捷名。临时条件直接写 `&[data-ready]`、`@media print` 等 CSS 条件。需要复用时定义 `const isReady = stateCondition('&[data-ready]')`，用 `[isReady]` 作为键。未知快捷名在创建时报告错误。 [主体状态条件](../../src/style-system/docs/主体状态条件.md)

直接把已有 Token 交给 `token()` 时，新定义继承来源的配置并引用其内容，名称由自身决定。追加 `state` 按条件合并。颜色或数值只需计算时，使用 `colorMix`、`oklch`、`add`、`multiply` 等表达式。新的独立用途则通过普通函数组合定义，返回新 Token。生产函数用于延迟求值等实际需要。

## 覆盖当前实例或修改既有定义

通过组件样式配置调用 `Token.set`，可以为当前实例写入字符串、数字或样式材料。传 `undefined` 清除覆盖。样式规则消费同一 Token 即可读取覆盖值。[实例配置中的 set](../../src/style-system/docs/Token定义与消费.md#实例配置中的-set)

正常组件把缺省值、状态和定义地址写在负责这个值的位置，再把它交给属性消费。手动 `declare` 或 `[existingToken, value]` 会在原定义之外再加一个赋值位置，只用于有明确归属需要的场合；环境发布正是这种有明确归属的场合。独立的局部配置应有自己的定义和消费位置。

`modify` 在明确的位置或条件下修改同一个 Token。编译处理扫描期间附加的修改，再按声明次序生成修改链。各消费位置的最终值按 CSS 层叠确定。[定义组合与 modify](../../src/style-system/docs/behaviors/Token的定义组合与modify.md)
