# Token 设计

普通 Token 表达样式值，[Context Token](#context-token-的环境作用) 表达元素所处的环境。两者都用 `token()` 创建，可以独立声明、引用、按条件修改或按实例覆盖。简单值、计算结果和 Token 都可直接作为 `JSSValuable` 交给声明或计算工具。

## Token 的基本结构

每次 `token()` 创建一个独立变量并登记完整名称。引用它取得 `var()`，调用它构造条件值。构造时消费 `state`，返回对象不保留状态表。

`JSSValuable` 是公共输入类型，包含字符串、数字、`JSSValue`、返回 `JSSValuable` 的延迟生产器和 `undefined`。计算产生的 `JSSValue` 记录依赖，并在消费位置用解析结果生成 CSS。公式中的 Token 以变量引用参与计算。需要独立控制计算结果时，可调用 `token(result)` 创建变量。

## 坍缩与名称注册

创建时统一登记完整 Name 与 `cases`。直接调用和 State 共用精确匹配、匹配 `1` 与范围比较。作者示例见[引用与坍缩](../../../docs/style/Token使用方法.md#引用与坍缩)。

```mermaid
flowchart LR
  subgraph Definition[定义阶段]
    T[来源 Token] -->|完整 Name| N[统一名称表]
    T -->|cases 指定的条件| N
    S[Token 或 Atom 的 State] -->|按键取调用能力| N
    N -->|调用| E[普通选择表达式]
    T -->|直接调用| E
  end
  T -->|直接引用| V[变量引用]
  E -->|生成 CSS if| B[浏览器在声明位置求值]
  V --> B
```

### 一次调用描述一次选择

`source(choice, fallback?)` 返回 `JSSValue`。单个样式材料等价于 `{ 1: choice }`，普通映射按键给出条件。Token 和其他 `JSSValue` 本身是样式材料。结果保留来源、各分支及兜底的依赖。调用不会写入来源或另建 CSS 变量。

| 输入键 | CSS 条件 |
| --- | --- |
| `1` | `style(--loading: 1)` |
| `plain` | `style(--appearance: plain)` |
| `'0.5'` | `style(--hotness: 0.5)`，精确匹配 |
| `'<0.5'` | `style(--hotness < 0.5)`，数值比较 |

普通键沿用 CSS 的精确匹配语义。以 `<=`、`>=`、`<`、`>` 开头的比较键生成原生范围条件。值输出直接拼出 `if()`，无需把 CSS 反解析成 AST。按键枚举顺序取首个匹配，省略兜底就不输出 `else`。比较要求两侧数值类型一致，见 [Chrome 142 范围语法](https://developer.chrome.com/blog/new-in-chrome-142/)。浏览器在表达式所在位置选择结果，声明 Token 时无需决定它属于布尔、枚举还是数值类型。

### 快捷键在定义时生效

`name` 登记完整 Token 调用能力。可选的 `cases` 是创建配置，数组中的每个字符串同时充当键和匹配值，对象的键是快捷名、值是精确值或范围条件。以下示例使用 Button 样式文件的局部定义和示例热度变量，展示各键对应的调用。

这里指定名称以便对照编译输出。

```ts
// loading
loading(value, fallback)
// plain
appearance({ plain: value }, fallback)
// hot
contextHotness({ '>=0.7': value }, fallback)
```

[名称表](../token/names.ts)按最终全名和显式分支名判重。先检查整组键，再发布绑定。登记仅持有弱引用，临时定义回收后清理对应的名称与分支。Name 与 Name、Name 与分支、分支与分支相撞都在注册时抛错，不能由加载次序决定赢家。`token(source)` 创建新身份，引用来源结果，不重复登记来源的 Name 或分支。名称登记与 CSS `@property` 注册、局部赋值、实例覆盖相互独立。

只有 State 外层键查表。分支名只接受单个样式值或回调。未登记的名称给出警告并跳过，选择器和 @ 规则应放在规则地址。内层映射交给来源 Token 自己解释，分支名不会被递归当作另一个快捷键。每条外层规则都以此前的结果为兜底，后命中的规则优先。回调始终读取原基础材料。构造结束后只保留表达式和依赖，编译器、Mixin 与 `modify` 均无需理解快捷键。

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
| 已有 Token | 创建独立 Token，默认引用来源，并在新定义处解释新配置 |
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

状态回调读取同一份基础材料，例如 `hover: base => multiply(base, 2)`。浏览器在变量定义位置选择结果。

## Argument parser 的统一结果

参数入口归一基础材料、变量配置与生命周期。

```ts
{
  default,
  name,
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
| `name` | 创建时取得的完整名称。未指定时自动分配，登记、引用和修改共用。 |
| `Symbol.toPrimitive` | 计算属性键取完整 Name，包含生成器前缀，不含 CSS 的 `--`。 |
| `address` | 省略时随消费位置发布，派生时沿用来源地址。`'<scan-target-path>'` 显式重选当前消费地址。 |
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

**局部赋值要看谁负责决定取值。** 如果区域负责描述环境，或某个普通 Token 明确允许区域指定样式值，就在该区域的规则里写 `[token, value]`。

如果取值完全由 Token 自身的 `default`、`state` 和表达式决定，就避免从外部重复赋值。例如上面的 `foreground` 已在 `.Panel` 定义。以下写法都可能遮蔽它的原有定义，改用 `rules` 也有同样的风险。

```ts
// dangerous：为已有 Token 追加另一份基础或局部取值定义。
declare(foreground, 'blue')
rules('.Panel.Special', [foreground, 'blue'])
rules('.Panel.Special', [foreground, undefined])
```

同一主体依据环境选择结果时，在定义处表达。例如 `token(contentColor, { state: { disabled: mutedColor } })`。

独立用途或另一份配置创建新 Token，通过明确的消费位置接入。创建 reviewForeground 不会自动替换已经消费 foreground 的组件；既有引用仍指向原 Token。
复用材料和计算规则不要求复用同一个可被各处重新赋值的身份，不能为省一个对象而增加隐含替换关系。

这个约束减少的是控制和理解成本：外部重复声明会让读者同时追踪原定义、地址、状态、各处赋值及层叠顺序，也会要求系统决定 state 到底以哪份声明为基础。
把条件变化收回 state、把独立配置表达成新 Token 后，定义与变化的关系可以在所属主体处读完。
选择依据不是避免创建 Token 的性能开销，而是避免没有独立职责的控制点和多处定义入口。

declare 及等价 Token entry 保留原能力，不加 assert、类型禁用或运行时警告；这是调用方遵守的君子协定。
编译器沿依赖输出变量定义和引用，`rules` 登记规则，`modify` 加工控制点的结果。

## Context Token 的环境作用

**概念独立。** 普通 Token 回答“这条样式用什么值”，Context Token 回答“我处在什么环境里”。提供方描述环境，具体样式自行决定是否响应、怎样响应。这样，提供方无需知道区域里会出现哪些元素，也能让它们各自适应同一个环境。

例如，“这片区域处于禁用状态”在选定任何颜色、光标或透明度之前就有意义。即使以后改了禁用时的外观，这个环境的含义仍然成立。禁用时用多大的不透明度则是具体的样式选择。

**实现统一。** Context Token 和普通 Token 共用 `token()` 和同一套声明、引用机制。提供方通过 `[token, value]` 描述本区域的环境，后代借助 CSS 继承取得它，在需要的声明中直接引用同一个 Token，无需专用类型或读写接口。

判断依据是 Token 表达的含义。`:root` 上的默认值、祖先的局部赋值和后代的继承都只说明值如何传递。具体写法见 [Context Token 使用方法](../../../docs/style/Token使用方法.md#context-token)。

## 根据地与自身定义

显式 `address` 固定 `default` 和 `state` 的发布位置，全局材料应明确写 `address: ':root'`。省略时，同一 Token 在各实际 AST 消费地址分别发布其定义，`address` 字段保持省略。派生定义可给出 `address: '<scan-target-path>'`，显式改用完整消费地址。此键仅用于 Token 地址配置。`conditionToken` 使用它在每次 `onScan` 访问时追加条件供值。见[主体状态条件](主体状态条件.md)。

`default` 是 Token 自身定义的基础。编译器按实际消费发布变量，指定地址但未使用的定义不会自行挂载。

正常用法中，状态回调以所属 Token 的基础内容为 base，既定 modify 对表达式的加工仍按其契约处理。state 不是按对象书写顺序依次加工的流水线，某状态的固定值不会自动成为另一状态回调的基础。显式固定在祖先地址的公式仍遵循 CSS 继承，不因后代消费而搬到当地重算；未指定地址的定义则随每个消费位置发布。

危险重声明仍保留底层层叠和根据地选择行为。调用方自行承担它改变基础、遮蔽状态或影响其他引用的后果，不能把这些额外关系当成正常定义的必要步骤。

CSS 声明目标由变量名称派生。

值依赖通过内容引用表达，附加规则由 `onFirstScan` 提供。编译跟踪进入 AST 的对象及其实际引用。

## State 可以独立复用

需要多次使用同一份 State 时，保存传入的对象。已登记的条件直接写简写键。需要完整映射时使用 Token 对象作为计算属性键。详见 [状态与定义组合](../../../docs/style/Token使用方法.md#状态与定义组合)。

```ts
const feedback = { disabled: 0.5 }
const opacity = token(1, { state: feedback })
const localOpacity = atom(1, feedback)
```

State 外层按 Name 或分支名取得调用能力。单个值匹配 1，内层对象按精确值或范围匹配。外层后枚举的键优先。结果是普通表达式，回调从原始基础值计算，编译器不再遍历状态。CSS 选择器、伪类与媒体查询直接用于规则地址。

## 产生 Token 的函数

`add` 和 `multiply` 等计算工具返回 `JSSValue`，可以直接交给声明。需要独立地址、状态或覆盖的结果，由定义方显式创建 Token。

```ts
const gap = token('8px', 'gap')
const calcGap = multiply(gap, 2)
const largeGap = token(calcGap, 'large-gap')
```

`calcGap` 的消费者输出 `calc(var(--gap) * 2)`。使用 `largeGap` 时，编译器另发布 `--large-gap: calc(var(--gap) * 2)`，消费者读取 `var(--large-gap)`。

## 继承定义与延迟生产

`token(source)` 默认引用来源并继承地址、`@property` 注册、扫描和编译配置。新定义取得独立名称，追加的 `state` 只作用于新定义。`default` 可以显式替换基础材料。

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

`declareTokenStyles({ size: selectedVariants.size })` 直接使用已注册的 Name，与用 `[contextSize]` 作键等价。分支名只能用于选值。该函数将完整 Token 名称映射为 CSS 变量名，保留各字段的标量或 Source。Piv 逐项读取并写入或撤销内联变量。组件样式配置通过 `Token.set` 同步收集实例覆盖，样式材料在实例作用域中求值得到 CSS 标量。[实例配置中的 set](Token定义与消费.md#实例配置中的-set)
