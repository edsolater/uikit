# Condition Token 按扫描目标提供浏览器原生状态

**已实施。** [首轮实施记录](../../agents/运行方案/261227_ConditionToken按扫描目标提供浏览器原生状态_实施详情.md)。 Button 作者写下 `hover: baseShadow` 后，样式系统就有足够的信息让浏览器在悬停时切换阴影。作者无需先声明 `0`、另写一条 `:hover` 规则赋 `1`，再把结果接回阴影。本计划负责[全局图](#全局图)中的原生条件供值环节，接收样式实际使用的位置，向[已有的 Token 坍缩与 State 简写](261227_Token与Atom在定义时将State转为值表达式.md)交付普通 Token。后者继续负责名称登记、分支选择和通用值输出。

## 从作者写法判断是否完成

```ts
// 摘取悬停这一项。实际 Button 保留外观、按下和禁用的例外及其优先级。
const buttonBoxShadow = buttonToken(baseShadowSmall, {
  state: { hover: baseShadow },
})

// 同一条件也可以直接调用、作为数值使用，或给局部 Atom 提供条件。
const cursor = hover('pointer', 'auto')
const offset = multiply(hover, '2px')
const outline = atom('none', { focusWithin: '1px solid currentColor' })
```

这几种写法都要让来源 Token 进入正常依赖链。只用字符串键的入口也要能单独加载，不能依赖另一个组件碰巧先导入定义。组件作者无需补注册、重复的 `rules()`、事件监听器、`data-*` 镜像或手写变量。普通样式和已有 Mixin 继续在同一部件的一次 `rules()` 中组织。

**Condition Token 是给 Token 配好值来源的快捷构造函数。** 它可以承担提供环境信息的职责。返回对象只有普通 Token 的身份。引用、坍缩、Name、cases、State、Atom、修改和实例作用域都沿用原协议。State 在构造时结束，不接受选择器路径，不新增类型标签、专属注册表或编译分支。

## 全局图

```mermaid
flowchart TD
  A[原生伪类条件] --> B[快捷构造普通 Token]
  B --> C[已有 Name 注册与值依赖]
  D[组件的 State 或 Atom] --> C
  E[直接引用或调用] --> C
  C --> F[JSS 扫描实际声明]
  F --> G[解析本次定义地址]
  G --> H[普通 Token 在该位置提供 0]
  G --> I[同一位置匹配伪类时提供 1]
  H --> J[浏览器计算变量]
  I --> J
  K[指针或焦点变化] --> J
  J --> L[属性或样式控制点消费变量]
```

JSS 在编译时准备声明。交互发生后，浏览器负责选择器匹配和重新求值。后续 Group Hover 涉及提供方与消费方分离以及相应的 Condition Path 支持，本轮不决定组标记、祖先路径、继承方案或 API。Props、Variant、Status 直接提供环境、原生禁用与业务禁用的组合另议，本轮不改这些语义，也不触及其他组件、Menu 和业务项目。

## 第一批原生条件

```ts
// 示例签名。快捷构造函数接收已有 Condition，并返回 token() 的结果。
const hover = conditionToken(isHovered, 'hover')
const focusWithin = conditionToken(isFocusedWithin, 'focusWithin')
```

| 使用意图 | 浏览器依据 | 验收时观察什么 |
| --- | --- | --- |
| `hover` | `:hover` | 指针进入、离开目标，兄弟元素不串值 |
| `active` | `:active` | 按下时生效，释放后复原 |
| 自身获得焦点 | `:focus` | 仅后代获焦时，自身不匹配 |
| `focusWithin` | `:focus-within` | 自身或后代获焦时生效，焦点移出区域后复原 |
| 可见焦点 | `:focus-visible` | 跟随浏览器的可见焦点判断 |

这里把用户说的 Focus in 理解为区域内有焦点，采用 `:focus-within`。不监听 `focusin` 事件。现有 [interaction.ts](../../src/style-system/pieces/conditions/interaction.ts) 的旧快捷名 `focus` 指向 `:focus-visible`，`isFocused` 才指向 `:focus`。实施前核对实际消费，区分这两个含义，不能静默更改已有焦点语义。复用现有条件和名称，避免与 `contextHover` 等重复登记。只有原生条件属于这批定义，`loading` 仍由动作逻辑提供。

## JSS 如何解释 `<scan-target-path>`

建议把 `'<scan-target-path>'` 作为完整的特殊 `address` 键。尖括号和连字符属于键名。它表示**每次扫描到本次值实际求值的声明时，取该声明的完整目标路径**。保留已有层、媒体条件和选择器，再在这条路径上追加原生伪类。不能把第一次扫描的地址写回共享 Token，也不能把这个键作为选择器输出。

| 地址输入 | 现状与目标 |
| --- | --- |
| `':root'` | 固定在根上。根的悬停状态无法代表每个按钮。 |
| 显式固定地址 | 继续使用指定位置。祖先上算好的变量不会因为后代读取而搬到后代重算。 |
| 省略 `address` | [cssHomePath](../../src/style-system/token/declare.ts) 已在最终地址缺省时取 `usagePath`。派生定义可能先继承来源地址。 |
| `'<scan-target-path>'` | 拟显式选择当前扫描目标。新定义可复用缺省地址的解析。派生定义要验证能否主动覆盖来源的固定地址。 |

用一对反例检查地址归属。指针在 Button 空白处，Button 匹配悬停，内部 Icon 自身没有匹配。

- Icon 的本地表达式直接调用 `hover`，本地 `0` 遮住外层的 `1`。
- Icon 只读取定义于 Button 的阴影变量，沿用 Button 已算出的悬停结果。不能因为 Icon 引用了阴影就把公式移到 Icon 上。

`<scan-target-path>` 由 JSS 解析。先对照省略地址、继承固定地址和显式重选当前地址的结果。若没有独立语义，保留显式写法的理由只剩可读性，复用现有解析，不另造路径系统。检查实例材料等缺少具体扫描位置的入口；无法定位时暂停该入口的设计，不能偷偷退到 `:root`。本轮不扩展任意路径模板语法。

## 改动前结构

文件以改造前的 Git 基线为准。中间版本曾在 Button 手工发布原生状态，最终由消费位置的扫描回调提供。

```text
src/style-system/architecture.md【文件】样式系统的公开入口、依赖方向与调用链
src/style-system/pieces/tokens/context.ts【文件】共享环境的名称、来源与值域
src/components/kits/Button/Button.style.ts【文件】圆角、光标与交互样式的条件值
src/style-system/token/declare.ts【文件】固定地址与当前消费地址的选择
src/style-system/compiler/style-nodes-to-content-nodes/node-compilation.ts【文件】消费处扫描通知与声明求值
```

## 目标结构

```text
src/style-system/architecture.md【更新，文件】样式系统的公开入口、依赖方向与调用链
src/style-system/pieces/tokens/context.ts【更新，文件】共享环境的名称、来源与值域
src/components/kits/Button/Button.style.ts【更新，文件】圆角、光标与交互样式的条件值
src/style-system/token/declare.ts【更新，文件】固定地址与当前消费地址的选择
src/style-system/token/conditionToken.ts【新增，文件】用普通 Token 的扫描回调提供原生条件值
src/style-system/token/conditionToken.browser.test.ts【新增，文件】浏览器原生伪类的匹配和退出
src/style-system/compiler/style-nodes-to-content-nodes/node-compilation.ts【更新，文件】消费处扫描通知与声明求值
```

## 扫描和输出

优先用 `onScan` 取得每次声明访问的 `conditionPath` 和角色，让普通 Token 的定义提供 `0`，由构造时配置的扫描行为在同址原生条件下提供 `1`。`onFirstScan` 每次编译按对象激活一次，不能拿首个使用地址代表其他位置。

允许同地址重复访问，先用现有同址覆盖机制。验证生成的赋值作为声明目标被再次扫描时能自然结束，不能反复追加 `:hover:hover`。不预设专用去重缓存，不引入交互时的 JS 工作。若实测不能收敛，先定位是哪一次访问被误当成新的消费。

以 Button 为例，下面是省略外层样式层和真实阴影变量名的等义输出。两个实例共享一套规则，各自匹配伪类。

```css
.Button {
  --hover: 0;
  --button-shadow: if(style(--hover: 1): var(--large-shadow); else: var(--small-shadow));
}
.Button:hover {
  --hover: 1;
}
```

## 施工步骤

`bun run scriptkit:check-plan-doc docs/plans/261227_ConditionToken按扫描目标提供浏览器原生状态.md`

1. **确定地址语义。** 以两个消费地址、同址多次引用、带层的嵌套地址、固定地址和派生定义对照输出。保留省略地址的行为。若出现首地址污染、路径丢失或特殊键进入 CSS，停止接入。
2. **验证最小供值链。** 先跑通 `hover` 的直接引用、调用、State 和 Atom。用 Bun 与 TypeScript 检查编译收敛、未使用时不发布、同址覆盖及移除消费者后的资源归属。不能重复注册名称或让编译器识别新的 Token 类别。
3. **接入其余伪类。** 用真实浏览器对照表中的焦点、按下和悬停行为，覆盖两个实例、嵌套元素和连续切换。对照原生伪类匹配结果，不能靠手工写入变量模拟通过。焦点命名未厘清时仅暂停相关映射。
4. **验收作者代码。** 在 Button 移除由快捷函数接管的手工赋值，完整阅读样式文件并对照改前后的规则登记数、样式行数和底层分支数。检查 plain 加悬停、禁用加按下的优先级。若仍要为原生状态逐个登记规则，或只把旧登记藏进包装函数，判定未完成。其他来源造成的多次登记单列，不能宣称整个部件已合并完成。

5. 更新 Architecture。按实际实现更新[样式系统架构](../../src/style-system/architecture.md)，核对[项目架构](../../Architecture.md)的公开入口。

**Architecture 验收。** 逐项核对目录、文件职责、公开导出、依赖和实际扫描链。不能把未落地的候选地址或 Group 能力写成现状。

等权条件的匹配和退出由[状态配方浏览器测试](../../src/style-system/test/状态配方读取变量当前CSS值.browser.test.ts)验证，使用 `:where()` 保持条件与默认值的优先级一致。

## 验收要求

- Architecture 与实际目录、文件职责、依赖关系和执行链路逐项一致。
- 对照浏览器原生匹配和计算值，等权条件退出后恢复默认值，特殊地址不得进入 CSS。

## 审计

- 需求覆盖｜检查 conditionToken 的定义、直接引用、调用、State 简写与 Button 的消费位置｜任一路径丢失本地默认值、原生匹配值或撤销行为
- 改动授权｜核对条件定义、扫描访问与根组件样式差异，区分原生状态和组件输入｜增加独立 Token 类型、Group 路径或让组件重复登记原生条件
- 声明顺序｜在浏览器中让同一元素切换伪类和等权条件，对照未匹配、匹配及退出时的计算值｜匹配值被默认 0 覆盖、退出后遗留值或同址重复发布

## 状态与分工

审查确认原生条件供值与 Group 边界已分开。当前已核对现有扫描入口、缺省地址与焦点语义。已在单元测试与浏览器中验证快捷构造和特殊地址。对于与默认声明同等优先的条件，匹配时的 1 在本地默认 0 之后输出。按[仓库入口](../../AGENTS.md)、[共享规则](../../../ai-rules/AGENTS.md)、[Plan 契约](../how-to-write-plan.md)及[统一分工](../../../ai-rules/rules/Agent-Crew-业务军队/规则.md)审阅。独立检查者核对用户意图与验收，精简者检查新增机制的必要性。取得实施授权后，由执行者按[第一性原理](../../../ai-rules/rules/Code-第一性原理.md)核对地址能力与现有生命周期，交付时从组件作者写法、实际 CSS 和浏览器行为三处验收。
