# Token 与 Atom 在定义时将 State 转为值表达式

**已实施。** [实施详情与验证结果](../../agents/运行方案/261227_Token与Atom在定义时将State转为值表达式_实施详情.md) [Button](../../src/components/kits/Button/Button.style.ts) 的圆角通常为 `999px`，只有 plain 外观取 `0`。目标是让作者直接写 `state: { plain: 0 }`，同时允许同一个连续数值按不同阈值选样式。本计划负责[全局图](#全局图)中从定义、注册、构造表达到浏览器选值的整段交接。

## 定义时说清变化，运用时解释值

用户把 Token 称为“样式思想的控制节点”，并指出“state 强就强在它定义的直观性上，然后坍缩写法强就强在它的运用上”。这两种写法可以出现在同一份定义里。

```ts
const buttonRadius = buttonToken('999px', {
  state: { plain: 0 },
})

const buttonOpacity = buttonToken(
  multiply(baseOpacity, contextEmphasis({
    soft: 0.7,
    normal: 0.9,
    strong: 1,
  })),
  {
    state: { disabled: base => multiply(base, 0.48 / 0.9) },
  },
)
```

圆角用一句例外就能说清。透明度先把强调程度解释成倍率，再描述禁用时如何衰减。示例合写了透明度公式，实际保留已有的 `buttonOpacitySource` 控制点。

**定义完成时，State 和 Atom 作为独立对象的职责就结束了。** `token()` 返回有身份的 Token，`atom()` 返回普通 `JSSValue`。两者都能保留生成值所需的依赖，后续消费者无须知道作者用过哪种写法。此时构造完的是表达式，浏览器仍会在环境变化时重新选值。

## 代码里只有 Token

**Context Token 是设计者对环境信息的称呼。** 当组件样式把加载状态提供给所在区域，供后代各自决定如何响应，承载这份信息的 Token 就承担了 Context Token 的角色。提供方在声明处说明它描述什么、缺省时如何取值、局部赋值有什么含义。名字里的 `context` 方便人阅读，代码不靠前缀识别角色。

只有一套 Token 类型、工厂、名称登记和调用协议。无需专属构造器、类型标签、注册表或运行时判断。**任何 Token 都能用作 State 的键。** 例如，边框样式本身是一个普通样式值，也可以用来选择边框宽度。

```ts
const borderStyle = token('solid', { name: 'border-style' })
const borderWidth = token('1px', {
  state: { [borderStyle]: { double: '3px' } },
})
```

这里 `borderStyle` 仍可直接交给 CSS 的 `border-style` 属性。作为键时，它与 `contextAppearance` 走同一条路径。

## Name 和 cases 共用一个名称空间

下面是提供方的目标定义。消费者可以直接引用、调用，或在 State 和 Atom 中用快捷键。完整参数和示例见[使用方法](../style/Token使用方法.md#引用与坍缩)与[设计协议](../../src/style-system/docs/Token设计.md#坍缩与名称注册)。

```ts
// 当前动作是否等待结果，默认空闲。
const contextLoading = token(0, { name: 'loading', address: ':root' })
// 当前区域的外观，默认轮廓。
const contextAppearance = token('outlined', {
  name: 'appearance', address: ':root', cases: ['filled', 'outlined', 'plain'],
})
// 示例环境用 0 到 1 表达从冷到热。
const contextHotness = token(0, {
  name: 'hotness', address: ':root', cases: { cold: '<0.3', hot: '>=0.7' },
})
```

1. 定义来源时，完整 Name 登记 Token 本身。`cases` 数组登记同名精确匹配，对象为精确值或比较条件命名。`plain` 绑定 `appearance` 的 `plain` 分支，`hot` 绑定 `hotness >= 0.7`。未登记的分支仍可调用。没有专用的布尔配置。
2. 每个键在注册时必须唯一。禁止 Name 互撞、分支互撞、Name 与分支互撞。冲突立即抛错，原有绑定保持不变。CSS 局部覆盖、`Token.set` 和 `@property` 不会再次登记名称。
3. `[contextLoading]` 经 `Symbol.toPrimitive` 取得 `loading`。它与字面量 `loading` 查到同一调用能力。保留 TypeScript 直接写计算属性的方式。字符串简写依赖来源模块先执行，不能靠编译阶段补登记。
4. `atom('pointer', { loading: 'progress' })` 调用 `contextLoading('progress', 'pointer')`。圆角简写调用 `contextAppearance({ plain: 0 }, '999px')`。只有外层键查表，内层键解释为条件。依赖随普通表达式保留。

## 全局图

下图为目标设计。名称表回答“定义引用了哪个 Token”，CSS 层叠和继承回答“这个元素现在取什么值”。同一 Token 在不同区域提供不同值，不会改变名称表中的对象。

```mermaid
flowchart TD
  A[组件输入、交互或浏览器条件] --> B[提供方样式声明环境]
  B --> C[当前元素生效的变量值]
  T[定义来源 Token] -->|注册副作用| N[Name 和 cases 的调用能力]
  D[State 的计算属性键或字符串] -->|快捷键| R[调用 Token 或指定分支]
  N --> R
  R --> E[构造普通值表达式]
  F[作者引用或调用 Token] --> E
  E -->|需要独立控制| G[Token 定义]
  E -->|局部使用| H[属性或 Mixin]
  G -->|变量引用| H
  G --> I[编译器输出变量与属性声明]
  H --> I
  C --> J[浏览器在表达式所在位置选值]
  I --> J
  J --> K[组件及后代各自呈现]
```

[组件样式的内联 Token 清理与 Mixin 职责接管](261226_组件样式的内联Token清理与Mixin职责接管.md)负责逐项判断哪些样式值得设控制点、由哪个 Mixin 组织，并验收组件改造。本计划负责值协议、编译输出和代表用例的验收。[Atom 条件值](261224_JSS编译器支持Atom条件值.md)和[状态写法及 omit](261224_JSS的Atom与Token状态写法及omit关键字.md)记录了原有展开机制与让位需求，本次重新判断如何满足这些用途。

组件迁移范围限 Button。共享接线涉及样式系统、实例配置读取、包入口的注册副作用和滚动样式的条件地址，不迁移其他组件，不动 Menu 和业务项目，不重做组件 Status、Controller 或 Modification，也不据此全面撤换 DOM 属性。

## Token 的创建、引用与调用

| 写法 | 作者表达的意图 | 交给下游的内容 |
| --- | --- | --- |
| `token(value, options)` | 在这里建立独立控制点 | 有变量身份的 Token，保留引用、修改与实例覆盖能力 |
| `multiply(contextHotness, baseSpace)` | 直接使用当前数值 | 普通算式，热度为 0.8 时取基础间距的 0.8 倍 |
| `contextHotness({ '<0.5': 'blue' }, 'red')` | 按阈值坍缩 | 热度为 0.4 时蓝色，0.5 时红色 |
| `contextSize({ small: 0.5, normal: 1, large: 4 / 3, xlarge: 2 })` | 按枚举解释当前尺寸 | 普通选择表达式 |
| `contextLoading('progress', 'pointer')` | 值为 1 时用第一项，其余用第二项 | 等价于映射 `{ 1: 'progress' }` 并给出默认结果 |
| `atom('pointer', { [contextLoading]: 'progress' })` | 用基础值和例外描述局部样式 | 普通选择表达式，无额外变量身份 |

保留工厂名 `token`。普通 Token 和 Context Token 都可以直接引用或调用。调用已有 Token 只构造表达式，不修改来源、不注册状态、不隐式创建变量。无需另设公开的 `match` 或 `ifElse`。同一个 Token 可以被不同消费者分别解释。

**环境默认值、样式基础值和未命中的结果各有含义。** 尺寸可以在环境声明处默认取 normal，消费者把 normal 与其他档位并列映射。圆角的 `999px` 则是多个外观共用的基础值。调用的第二个参数只负责未命中的结果，省略它就省略 CSS 的 `else`。

提供方没有本地赋值时沿用继承值，显式 `0` 会遮住外层的 `1`。`Token.set(undefined)` 撤销实例覆盖，恢复当前层叠结果。本地仍有定义时先用本地值。消费方依据生效值判断，无须识别祖先组件或追查值的来源。

## 改动前结构

文件以改造前的 Git 基线为准。初始实现由编译器展开 Atom，后续将条件处理移到构造阶段，再扩展名称和数值比较。

```text
package.json【文件】保留按名称导入时共享条件的注册副作用
src/components/tools/styleConfig.ts【文件】将配置读取与宿主清理交给实例读取入口
src/components/plugins/is.style.ts【文件】用规则地址表达滚动区支持条件
src/style-system/index.ts【文件】汇出实例读取和变量名解析两个公开能力
src/style-system/token/style-value-scope.ts【文件】按实例维护材料的创建、复用与清理
src/style-system/test/打包后的公开入口仍能生成样式.test.ts【文件】在打包产物中验证具名导入后的条件注册
src/style-system/architecture.md【文件】样式系统的公开入口、依赖方向与调用链
src/style-system/pieces/tokens/context.ts【文件】共享环境的名称、来源与值域
src/components/kits/Button/Button.style.ts【文件】圆角、光标与交互样式的条件值
src/style-system/token/core.ts【文件】可调用对象的构造和名称注册
src/style-system/atom.ts【文件】按名称调用对应值来源并依次叠加结果
src/style-system/value-state.ts【文件】迁入 Token 内部的条件表达式生成
src/style-system/state-condition-registry.ts【文件】退出值构造链路的旧条件路径注册
src/style-system/compiler/style-nodes-to-content-nodes/atom.ts【文件】已由构造期值表达式取代的专用展开
src/style-system/token/index.ts【文件】面向编译与样式调用方的公开能力
src/style-system/token/compilation.ts【文件】在领域内部准备声明内容与修改链
```

## 目标结构

```text
package.json【更新，文件】保留按名称导入时共享条件的注册副作用
src/components/tools/styleConfig.ts【更新，文件】将配置读取与宿主清理交给实例读取入口
src/components/plugins/is.style.ts【更新，文件】用规则地址表达滚动区支持条件
src/style-system/index.ts【更新，文件】汇出实例读取和变量名解析两个公开能力
src/style-system/token/style-value-scope.ts【更新，文件】按实例维护材料的创建、复用与清理
src/style-system/test/打包后的公开入口仍能生成样式.test.ts【更新，文件】在打包产物中验证具名导入后的条件注册
src/style-system/architecture.md【更新，文件】样式系统的公开入口、依赖方向与调用链
src/style-system/pieces/tokens/context.ts【更新，文件】共享环境的名称、来源与值域
src/components/kits/Button/Button.style.ts【更新，文件】圆角、光标与交互样式的条件值
src/style-system/token/core.ts【更新，文件】可调用对象的构造和名称注册
src/style-system/token/names.ts【新增，文件】完整名称和快捷分支的登记、冲突检测与查找
src/style-system/atom.ts【更新，文件】按名称调用对应值来源并依次叠加结果
src/style-system/value-state.ts【删除，文件】迁入 Token 内部的条件表达式生成
src/style-system/token/value-state.ts【新增，文件】精确匹配和数值范围的原生条件表达式
src/style-system/state-condition-registry.ts【删除，文件】退出值构造链路的旧条件路径注册
src/style-system/compiler/style-nodes-to-content-nodes/atom.ts【删除，文件】已由构造期值表达式取代的专用展开
src/style-system/compiler/index.ts【新增，文件】编译领域对外开放的编译与操作接口
src/style-system/compiler/compile.ts【新增，文件】在领域内部执行规则转换和样式输出
src/style-system/compiler/operation.ts【新增，文件】通用声明操作的创建和执行协议
src/style-system/token/index.ts【更新，文件】面向编译与样式调用方的公开能力
src/style-system/token/compilation.ts【更新，文件】在领域内部准备声明内容与修改链
```

## 构造、编译与浏览器各做什么

1. **在入口解释定义。** `token(base, { state })` 和 `atom(base, state)` 共用将基础值与变化组织成表达式的能力。回调读取所属定义的基础材料。构造后不暴露 `.state`，不保存供后续重放的状态表。`token(source)` 通过引用取得来源结果，停止复制和合并状态。需要单独改变基础时，在基础位置设控制点。
2. **按值组合。** Token 调用、Atom 结果和算式可以相互嵌套。保留变量引用、分支依赖、延迟材料与资源。可调用 Token 作为值传递时，不能被当成无参生产函数执行。Mixin 组织样式，`modify` 加工目标位置的结果，二者均无须遍历状态。
3. **延迟生成 CSS。** 值输出时组织原生 `if()` 与 `style()`。Compiler 继续处理通用声明、变量、依赖与真实 CSS 规则，停止从表达式反解析条件路径或枚举多个操作数的状态组合。
4. **在使用环境中验证。** 浏览器在变量定义处计算变量，在属性处计算直接使用的表达式。根上已经算好的变量传给后代后，后代改变同名环境不会使根公式在当地重算。需要跟随后代变化的表达式应落在能读到该环境的位置。

以加载光标为例，假定提供方已声明示例变量，`contextLoading('progress', 'pointer')` 和等义的局部 Atom 应得到这样的属性值。

```css
cursor: if(style(--loading: 1): progress; else: pointer);
```

若把同一选择放进有独立控制权的 Token，变量定义承载选择，属性读 `var(...)`。输出中允许存在提供环境的真实 CSS 条件规则。仅为消费这份环境，不再生成额外的 `[data-status]` 路径。

连续值比较同样直接生成 CSS 字符串。`contextHotness({ '<0.5': 'blue' }, 'red')` 用在颜色上时应输出以下声明。

```css
color: if(style(--hotness < 0.5): blue; else: red);
```

一次映射按键枚举顺序取第一个命中值。State 外层按枚举顺序把新的选择包在原结果外，后命中者优先。不能把相互重叠的多个快捷键按原顺序平铺进一个 `if()`。保留精确匹配、零值和省略兜底的语义。

## 施工步骤

`bun run scriptkit:check-plan-doc docs/plans/261227_Token与Atom在定义时将State转为值表达式.md`

| 阶段 | 交付 | 通过条件与停止信号 |
| --- | --- | --- |
| 1. 先核对名称 | 盘点现有完整名称、生成器前缀、匿名定义、短名称和直接引用旧 CSS 名的地方。统一注册 Name 与 cases | 三类重名都在创建时抛错，含反向注册及单次定义内的重复。失败不污染后续登记。计算属性与字面量查到同一来源，派生定义不重复登记原分支。若范围外组件因此无法加载，报告并暂停该切换 |
| 2. 扩展一次调用 | 支持 `<`、`<=`、`>`、`>=`，保留普通键与匹配 `1` 的简写 | 用 Bun 和 TypeScript 对照 CSS 及浏览器计算值。阈值 0.5 两侧和等号处逐一验证，含 0、0.4、0.5、0.8。用 0.2 同时命中两个上限，验证首项优先。动态更改同一变量时，直接乘法和两种分段规则各自更新 |
| 3. 接通简写 | 完整 Name、数组分支、对象别名和范围分支在 Token 与 Atom 共用调用路径 | 对照完整写法、简写和直接调用的值及依赖，验证普通边框 Token、回调基础值、未注册分支、无 else、数值 0。重叠快捷键后项优先。单独加载消费模块验证来源已登记，不能静默丢失样式 |
| 4. 在 Button 验证 | 由 Button 样式将 Props、Variant、Status 对应的属性及浏览器条件转换为局部环境。采用圆角和光标简写。热度仅作底层测试材料 | plain 圆角为 0，其余为 999px。加载时 progress，同时禁用时 not-allowed。filled 与 disabled、plain 与 hover 同时成立时阴影均为 none。核对透明度、间距单位及 plain 让出外距、内距和最小高度。保留原生禁用、交互与必要选择器 |
| 5. 回归并衡量复杂度 | 对照当前工作树与扩展后的核心、共享样式、Button，另保留原改造前基线。同步真实架构和行为说明 | 运行针对性单测、浏览器测试和类型检查，分开报告既有失败及新增失败。按相同口径比较非空非注释源码行和逻辑分支。若将复杂度转移给组件、恢复状态表或生成组合选择器，重新检查设计 |

回归覆盖两个实例及后代。对照根上计算与局部计算、外层为 1 时本地未提供和显式 0、实例赋值及撤销。Button 本地已有 0 时撤销恢复本地值。检查 `modify` 顺序、Mixin 倍率、多个条件值相乘、延迟材料和按需资源。旧测试中可观察行为仍须核对，依赖已退出的内部路径的断言改查值输出。不能用类型通过代替实际呈现。

打包时验证仅引入 `token` 也能使用原生条件简写。实例配置通过 `createTokenStyleReader` 提供读取与清理登记，调用方用 `cssTokenName` 取得真实名称。检查包入口的共享注册表和滚动区的支持条件。

6. 更新 Architecture。按实际实现核对样式系统架构中的公开入口、依赖方向和构造到编译的顺序。

## 验收要求

- Architecture 与实际目录、文件职责、依赖关系和执行链路逐项一致。
- 单独打包后从公开入口使用简写，核对名称冲突、分支顺序和实例撤销。

## 审计

- 需求覆盖｜按名称、枚举分支、连续数值和布尔值分别核对直接取值、调用、State 与 Atom 的 CSS 和浏览器结果｜出现重复名称覆盖、缺省误作 0、条件丢失或重新解析 State 路径
- 改动授权｜逐项对照 Token 名称、调用参数、公开出口和组件样式差异，核查直接使用与撤销｜擅删语义名称、外泄私有状态表或改动无关组件的行为
- 求值与编译｜比较同源长属性、不同声明和重编译三种生产器调用次数，同时检查编译器的跨域引用｜同一声明重复求值、不同声明互用缓存或从外部编排私有阶段

## 实施判断与审查结论

- **名称登记。** 完整名称与分支在创建时统一判重，临时对象使用弱引用。未登记的名称在构造时给出警告并跳过。选择器和 @ 规则留在规则地址。用作值来源时由条件 Token 提供环境。
- **浏览器求值。** 实测普通自定义属性的范围比较、动态更新和局部覆盖。一次调用按首个匹配分支选值，外层状态按最后命中的规则选值。无匹配的 `if()` 不承担声明让位。

按[仓库入口](../../AGENTS.md)、[共享入口](../../../ai-rules/AGENTS.md)、[Plan 契约](../how-to-write-plan.md)和[Crew 分工](../../../ai-rules/rules/Agent-Crew-业务军队/规则.md)组织审阅。作者核对使用意图，独立检查者复查全文。获授权后由实施者按[第一性原理](../../../ai-rules/rules/Code-第一性原理.md)核对新增职责，验收者从组件实际结果反查控制点及编译路径。
