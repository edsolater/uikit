# Token 设计

Token 表达可以独立引用、声明、按条件修改或按实例覆盖的 CSS 变量。简单值、计算结果和 Token 都可直接作为 `JSSValuable` 交给声明或计算工具。

## Token 的基本结构

每次 `token()` 创建一个变量身份。对象保存 `default` 和可选的 `state`、`address`、`registration` 等配置。变量消费时提供 `var()` 引用，编译器按实际消费发布基础定义和状态。匿名变量在需要引用时取得稳定名称。

`JSSValuable` 是公共输入类型，包含字符串、数字、`JSSValue`、返回 `JSSValuable` 的延迟生产器和 `undefined`。计算产生的 `JSSValue` 记录依赖，并在消费位置用解析结果生成 CSS。公式中的 Token 以变量引用参与计算。需要独立控制计算结果时，可调用 `token(result)` 创建变量。

## 创建写法

基础内容固定放在第一个参数，名称、状态和地址等配置放在第二个参数：

```ts
// 基础值及名称。
token(value, name)

// 仅提供基础值。
token(value)

// 状态与名称写在配置中。
token(value, {
  state: {
    hover: base => multiply(base, 2),
    active: 4,
  },
  name: 'name',
})
```

第一个参数保存为 Token 的 default；如果它是已有 Token，则继承来源配置。普通对象和数组直接作为基础数据，不从其字段中提取 default、hover 或其他配置。

### 参数入口负责输入语法

创建入口处理来源继承，argument parser 归一基础内容和第二参数配置，CSS 输出不再判断原始写法：

| 首参数             | 解析方式                                                           |
| ------------------ | ------------------------------------------------------------------ |
| 可直接消费的原语   | 作为基础内容，例如 token('2px')                                    |
| 已有 Token         | 创建独立 Token，继承来源配置并合并追加 state；default 默认引用来源 |
| `JSSValue` 计算结果 | 作为基础内容，按依赖读取公式中的变量引用                           |
| 内容生产函数       | 作为延迟内容保存，创建时不执行                                     |
| 普通对象或数组数据 | 原样保存为基础数据，由普通格式或第二参数中的特殊输出方法解释       |

不再从第一个参数解析状态简写；即使数据含有 default、hover 等字段，它们也只是数据。没有提供 state 时不生成隐式空状态。

```ts
const spacing = token('2px')
const sequence = token(['2px', '4px'])
const metadata = token(
  { duration: 200 },
  {
    toCSSString: data => `${data.duration}ms`,
  },
)
```

对象和数组无需额外包装；特殊格式通过第二参数提供 toCSSString 和 dependencies，不把基础数据当成定义配置。

状态规则中的 `base` 是这个 Token 的基础值，类型为 `JSSValuable`，可能直接是字符串或数字。例如基础值为 `2`，则 `hover: base => multiply(base, 2)` 表达悬停时使用基础值的两倍，`active: 4` 表达按下时直接使用固定值 `4`。这些取值随浏览器中的 CSS 条件生效。

## Argument parser 的统一结果

参数入口将创建输入归一为八个字段。后续按已归一的内容、变量配置和生命周期处理。

```ts
{
  default,
  name,
  state,
  address,
  registration,
  onFirstScan,
  onScan,
  compileWaveIndex,
}
```

## Token 属性与方法的职责

归一字段和扩展协议的职责如下。

| 属性或方法 | 职责 |
| --- | --- |
| `default` | 保存原始基础值，基础定义可引用其他变量或使用计算结果。为 `undefined` 时可保留外部写入用途，省略默认声明。 |
| `name` | 显式 CSS 名称，可省略。自动名称与对象身份关联，声明、引用和修改共用。 |
| `state` | 条件到固定值或基础值回调的 Map，由 CSS 条件决定当前取值。 |
| `address` | 默认为各实际消费位置，可显式固定默认值与状态的发布位置。 |
| `registration` | 按需提供 `@property` 的 `syntax`、`inherits`、可选 `initialValue`。注册初始值与 `default` 独立。 |
| `onFirstScan` | 每对象每次编译首次扫描时可提供附加规则，包括进一步的修改。 |
| `onScan` | 每次实际访问通知声明路径、目标、角色和 AST。 |
| `compileWaveIndex` | `onCompile` 可开始执行的最早波次。 |
| `onCompile` | 按对象执行一次的 AST 生命周期回调，通过 Controller 操作节点并返回 `void`。 |
| `dependencies`、`toCSSString` 配置 | 在基础定义处声明结构化数据依赖及输出方式，输出函数可读取编译后的子内容。 |
| `token.toCSSString()` | 输出该变量的 `var()` 引用。 |
| `set(value)` | 在同步实例作用域写入 CSS 标量或样式材料，`undefined` 清除覆盖。 |

同址声明顺序由声明系统处理。变量定义以实际地址和引用为依据。

## 声明由架构完成，Token 不推荐外部重复声明

**调用方定义 Token 和属性 entry，架构负责生成声明；调用方不再手动调用 declare。**
rules 的第二参数接收对象、二元 entry、Mixin 结果及其嵌套集合，由入口统一展开和登记。
普通 CSS 属性或 Key 是属性 entry 的目标，Token 可以作为其内容：

```ts
const gap = token('2px')
const foreground = token('black', { address: '.Panel' })

rules('.Panel', { 'padding-left': gap })
rules('.Panel', [$color, foreground])
```

上例中的 `gap` 随消费位置建立变量定义，`foreground` 在 `.Panel` 发布定义。两条属性声明都引用相应变量。
这两类声明分别属于属性消费和 Token 定义，不需要调用方在两处重复提供同一基础值。

**正常用法在 Token 创建时用 default、state 及既定表达式加工确定取值，不再把它作为外部赋值控制点。**
以下写法仍允许执行，但属于 dangerous 操作；不能把显式函数改成隐式 entry 就称为正常定义：

```ts
// dangerous：为已有 Token 追加另一份基础或局部取值定义。
declare(foreground, 'blue')
rules('.Panel.Special', [foreground, 'blue'])
rules('.Panel.Special', [foreground, undefined])
```

同一主体在某个条件下取不同值，放入该 Token 的 state；条件不局限于 hover、active，也可以表达区域、主题和组件分类：

```ts
const whenSpecial = stateCondition('&.Special')
const foreground = token('black', {
  address: '.Panel',
  state: [
    [whenSpecial, 'blue'],
    ['hover', base => oklch(base, { alpha: 0.8 })],
  ],
})
rules('.Panel', [$color, foreground])
```

独立用途或另一份配置创建新 Token，通过明确的消费位置接入。创建 reviewForeground 不会自动替换已经消费 foreground 的组件；既有引用仍指向原 Token。
复用材料和计算规则不要求复用同一个可被各处重新赋值的身份，不能为省一个对象而增加隐含替换关系。

这个约束减少的是控制和理解成本：外部重复声明会让读者同时追踪原定义、地址、状态、各处赋值及层叠顺序，也会要求系统决定 state 到底以哪份声明为基础。
把条件变化收回 state、把独立配置表达成新 Token 后，定义与变化的关系可以在所属主体处读完。
选择依据不是避免创建 Token 的性能开销，而是避免没有独立职责的控制点和多处定义入口。

退出正常编写方式的是手动声明和 Token 的外部重复赋值，不是 CSS 声明能力。Context Token 的提供方声明另计：那份取值本来就归属于各提供位置，属于 Context Token 一节的正常用法。
declare 及等价 Token entry 保留原能力，不加 assert、类型禁用或运行时警告；这是调用方遵守的君子协定。
编译器仍生成 Token 的默认与状态声明，rules 仍登记普通属性声明；onFirstScan、onCompile 及 modify 的既定编译职责保留。

## Context Token 的环境作用

Context Token 不是新机制，是把具名 Token 当作环境值使用。提供方用普通 Token 声明在祖先发布值，后代消费同一 Token 时直接引用，借助 CSS 层叠与继承取得该值；不消费的后代不受影响。编译器在消费时按 root 地址发布默认值，没有提供方时后代取得它。若省略 address，定义会落在消费处遮住祖先值。提供方在自身规则用 Token 目标声明发布环境值，属于 Token 声明能力的正常用法；它成立的理由是这份取值本来就归属于各提供位置，不是外部对已有取值的重复覆盖。用法见 [Context Token](../../../docs/style/Token使用方法.md#context-token)。

## 根据地与自身定义

显式 `address` 固定 `default` 和 `state` 的发布位置，全局材料应明确写 `address: ':root'`。省略时，同一 Token 在各实际 AST 消费地址分别发布其定义，`address` 字段保持省略。

`default` 是 Token 自身定义的基础。编译器按实际消费发布变量，指定地址但未使用的定义不会自行挂载。

正常用法中，状态回调以所属 Token 的基础内容为 base，既定 modify 对表达式的加工仍按其契约处理。state 不是按对象书写顺序依次加工的流水线，某状态的固定值不会自动成为另一状态回调的基础。显式固定在祖先地址的公式仍遵循 CSS 继承，不因后代消费而搬到当地重算；未指定地址的定义则随每个消费位置发布。

危险重声明仍保留底层层叠和根据地选择行为。调用方自行承担它改变基础、遮蔽状态或影响其他引用的后果，不能把这些额外关系当成正常定义的必要步骤。环境值的提供方声明属于取值归属，不是这里说的重声明。

CSS 声明目标由变量名称派生。

值依赖通过内容引用表达，附加规则由 `onFirstScan` 提供。编译跟踪进入 AST 的对象及其实际引用。

## State 可以独立复用

State 放在第二参数的 state 中，可以直接定义，也可以独立复用。输入支持快捷名对象、Map、单个条件 entry，以及这些形式的任意嵌套数组或 Iterable。入口按顺序展开容器，entry 保持条件和值的配对。条件只接受静态预置快捷名或 StateCondition：字符串键与 entry 中的字符串都查同一张预置表，条件对象不隐式转成字符串。

```ts
const whenCompact = stateCondition('&[data-density="compact"]')
const emphasisState: TokenStateInput = [
  [whenHover, base => multiply(base, 2)],
  [whenCompact, 4],
]

const emphasis = token(2, {
  name: 'emphasis',
  state: emphasisState,
})
```

独立 State 保存可复用的状态规则，接收它的 Token 提供基础值。辅助函数可以返回对象或条件 entry，调用方直接放进嵌套组合，不必先展开或转换为 Map：

```ts
const buttonColorSource = buttonToken(brandColor, {
  state: [interactiveColorStates({ chromaResponse: 1 }), { danger: badColor }],
})
```

argument parser 一次归一为 `Map<StateCondition, TokenStateRule>`，后续流程不再识别容器写法。已定义的 Token.state 也可以直接参与组合，不使用对象展开或 Object.entries 读取 Map。

StateCondition 直接使用单个 Condition 的 { header } 对象。参数入口将静态预置快捷名换成 stateConditionRegistry 中的原对象；同 header 的规则归一为一项，后值覆盖前值并保留首次插入位置，最终 Map 保留条件对象。编译直接消费该 Map，不增加解析结果包装、额外身份元数据或状态排序。

组件级 state 优先使用稳定的静态预置快捷名，Style System 内部优先引用集中定义的 StateCondition 变量，便于复用和维护条件；这是写法约定，不限制另一种合法输入，见[主体状态条件](主体状态条件.md#token-提供状态反馈)。

`stateCondition(input)` 从根入口创建一个局部主体条件，不登记名称。组件可直接将临时的 `whenComponentState = stateCondition(...)` 对象放入 state，无须也不应为它登记全局简写；hover、active 等常用稳定条件使用现成快捷名。快捷名映射只由 Style System 所属 Pieces 条件模块维护，由 stateConditionRegistry 汇总。共享和局部条件都可直接用于 state，不提供条件组合 API。映射保留原对象与 CSS，不包裹 :where()，也不决定排序；同一属性按原生特异度和定义顺序层叠。这是职责与编写约定，不增加冻结或运行时权限机制。

未定义字符串在创建 Token 时立即报错，不回退为 CSS 条件。`'&[data-ready]'`、`'@media (...)'` 等原始 CSS 必须先交给 stateCondition，再以对象 entry 输入 state；没有原始字符串例外。普通 rules 的字符串仍表示 CSS 地址，不查状态快捷名表。

`hover`、`active` 字符串与对应对象只判断交互状态；`whenEnabled`、`whenDisabled` 等条件独立匹配，不默认互相排除。不同属性的状态效果共同生效，同一属性按 CSS 层叠决定结果。Map 状态可以直接参与嵌套组合；手动读取它仍使用 Map 迭代，不使用 Object.entries 或对象展开。

## 产生 Token 的函数

`add` 和 `multiply` 等计算工具返回 `JSSValue`，可以直接交给声明。需要独立地址、状态或覆盖的结果，由定义方显式创建 Token。

```ts
const gap = token('8px', 'gap')
const calcGap = multiply(gap, 2)
const largeGap = token(calcGap, 'large-gap')
```

`calcGap` 的消费者输出 `calc(var(--gap) * 2)`。使用 `largeGap` 时，编译器另发布 `--large-gap: calc(var(--gap) * 2)`，消费者读取 `var(--large-gap)`。

## 继承定义与延迟生产

直接调用 `token(source)` 时，新定义以来源变量引用为默认内容，并继承来源的地址、状态、注册、扫描和编译配置。新定义单独命名或使用自己的自动名称。新增配置覆盖继承项，`state` 按条件合并，同条件后值覆盖并保留原位置，新条件追加。`state: {}` 保留继承状态，`state: undefined` 清空。`default` 可显式改成不同类型。

用 `token(multiply(source, 2))` 创建的变量以算式为基础，算式通过引用读取来源。延迟生产函数在编译实际消费时运行，例如 `token(() => currentWidth)`。

一组定义共享语义前缀和固定位置时，由生成器预设共性。

```ts
const panelToken = createNewTokenGenerator({
  prefixName: 'panel',
  address: '.Panel',
})
const panelSurface = panelToken(surfaceColor, { state: { hover: paperColor } })
const panelSpace = panelToken(baseSpace)
```

名称由前缀和自动标识组成，地址来自生成器配置。生成器未设置地址时，定义随消费位置发布。其余配置按 Token 的创建契约处理。[生成器 API](样式系统API参考.md#创建-token)

## 扫描、编译回调与 CSS 输出

`onFirstScan` 在一次编译首次扫描到对象时调用。后续位置或编译波复用它提供的规则。新的一次编译重新执行首次扫描，它提供的规则也可以包含 `modify`。

`onScan(context, ast)` 接收 `JSSScanContext` 和本次编译的 AST Controller。可按当前声明路径和键查询队列。同一对象出现在两个属性里时，各位置分别通知，等待编译波后重新访问也会通知。访问随后可能因节点替换、删除或组合而退出。

`onCompile` 每对象每次编译调用一次。回调可以在当前通知中通过 Controller 设置内容或插入节点，返回 `void`。`compileWaveIndex` 指定执行的最早波次。变量在不同消费位置准备定义时继续共享该对象的生命周期。Token 的 `toCSSString()` 返回变量引用，创建配置的格式器则输出定义值，格式器读取的是已解析依赖。

## 修改、资源和实例覆盖

`modify(target, recipe)` 在明确位置或条件下修改一个 Token。配方读取当前结果并返回值，后一步可以读取前一步的结果。`onFirstScan` 提供的规则和 `onCompile` 插入的节点也可以引入修改，编译完成节点及资源队列处理后按声明顺序输出。[定义组合与修改](behaviors/Token的定义组合与modify.md)

`JSSValue` 可通过依赖引用具备生命周期的资源。CSSFunction 定义与动画帧各自由对应资源对象按需提供，编译器沿实际内容引用激活资源，其最后的消费退出时释放。显式 `registration` 的 `initialValue` 可依赖普通值输入，由注册规则负责准备。[按需资源与同名替换](behaviors/按需资源与同名替换.md)

实例覆盖由组件样式解释器同步收集。样式材料在实例作用域中求值得到 CSS 标量，Piv 写入或撤销对应的内联变量。[实例配置中的 set](Token定义与消费.md#实例配置中的-set)
