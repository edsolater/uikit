# JSS 的 Atom 与 Token 状态写法及 `'omit'` 关键字

Button 在普通文档流中使用半倍基础外边距。切换到 plain 时，整条外边距声明让位，页面自己写的间距就能生效。组件作者只需写一行，不需要导入 `omit`。

```ts
margin(atom(0.5, { plain: 'omit' }))
```

**状态为待审阅，尚未实施。** 本计划负责[全局图](#全局图)中从样式作者传入状态到编译器决定声明是否输出的区段。[JSS 编译器支持 Atom 条件值](261224_JSS编译器支持Atom条件值.md) 已建立 Atom 的编译与求值能力，本次改变公开写法和关键字识别方式，接管旧用法的迁移与回归。[组件默认 Margin 与布局 Gap](261223_组件默认Margin与布局Gap.md) 决定间距行为。[childMargin](261224_childMargin控制子项外边距.md) 另管父容器对子项的控制，本轮不实施。

## 全局图

```mermaid
flowchart LR
    A["组件样式"] --> B["Atom 直接接收状态表"]
    A --> C["Token 从 options.state 取得状态表"]
    B --> D["普通 TS 函数 margin 接收一个值"]
    B --> E["声明或算式"]
    D --> E
    C --> F["变量定义与引用"]
    E --> G["编译器按值所在的位置处理省略"]
    F --> G
    G --> H["浏览器应用 CSS 或沿用外部样式"]
```

## 调用契约

用户明确要求 Atom 的第二项固定是状态表，Token 的状态是众多配置中的一项，`'omit'` 可以直接写成字符串。三个入口分别承担以下职责。

```ts
const opacity = atom(1, { hover: 0.8, [isDisabled]: 'omit' })

const buttonColor = token('black', {
  name: 'button-color',
  state: { hover: 'blue', disabled: 'omit' },
})

margin(atom('4.5rem 2.25rem', {
  '&[data-level="2"]': '3rem 1.5rem',
  '&[data-level="3"]': '2rem 1rem',
  '&:is([data-level="4"], [data-level="5"], [data-level="6"])': '1.5rem 0.75rem',
}))
```

- **Atom** 用 `atom(value, state?)`。没有状态时只传值。移除 Atom 的选项包裹、`if` 指令及其编译分支。条件键沿用快捷名、具名 StateCondition 和显式 CSS 条件。
- **Token** 用 `token(value, { ...options, state })`。定义、读取、继承、覆盖和派生都使用 `state`。保留变量名、地址、格式化、实例覆盖和修改能力。两种入口共享状态解析，保留对象、条目、Map、回调和重复条件的既有顺序。
- **margin** 只接收一个可选值，保留 `margin()` 与 `margin(0.5)`。调用时由普通 TypeScript 函数返回声明。数字按 `baseMargin` 的倍率解释，长度和双值间距原样使用。Atom 各分支遵守相同规则。组件决定 plain、标题层级等条件，margin 负责流内限制。编译器只看到返回的声明。
- **迁移范围** 覆盖全项目的组件、共享样式、插件、应用示例、测试、类型、公开出口和现行文档。移除旧 `when`、Atom 专用 `if`、margin 第二参数及旧省略对象的导入和导出，不保留双写法。保留普通 TS 条件、Foundation 的 State、其他同名 API 和历史计划。暂不实现 Atom 自动提升为 Token。

## 关键字和条件边界

| 输入位置 | 目标行为 |
| --- | --- |
| `atom(1, { disabled: 'omit', hover: 0.8 })` | disabled 命中时默认值和 hover 都让位。解除后恢复当前状态应有的值 |
| `atom('omit', { hover: 0 })` | 默认不贡献声明，hover 时输出数字零 |
| Token 的 `state` 中直接写 `'omit'` | 延续同主体的引用省略规则，保留其他消费者和变量定义，间距简写按原有方向规则处理 |
| 声明值或可拆分的间距项中原本使用省略对象的位置 | 直接写 `'omit'`，只跳过对应声明或该项，保留其他方向和同址独立声明 |
| CSS 文本、选择器、变量名、格式化数据 | 不扫描字符串内容。CSS 的 `content: "omit"` 仍显示文字，业务数据中的同名字段仍交给格式化函数 |

### 缺少状态与显式让位

| 状态表 | plain 命中时的结果 |
| --- | --- |
| `atom(0.5)` | 使用默认值 0.5 |
| `atom(0.5, { plain: undefined })` | 等同于没写 plain，仍为 0.5 |
| `atom(0.5, { plain: 'omit' })` | 整条声明让位，外部样式生效 |
| `atom(0.5, { plain: 0 })` | 明确输出零 |

用户最终决定把值为 `undefined` 的状态项视为对象中不存在的项。Atom 与 Token 共用这项语义。对象、条目、Map 中的空项不参与条件覆盖，也不能抹掉继承来的有效状态。状态回调返回 `undefined` 时不产生该状态的声明，返回 `'omit'` 时才执行排除。回调仍在原来的求值时机执行。缺少状态表、`margin()` 的默认参数、普通业务数据和字符串 `'undefined'` 都不触发关键字语义。不能用 `0`、`unset`、无效变量或事后删除 CSS 文本模拟让位。

移除 `if` 时须核对条件方向。`[isDisabled]: 'omit'` 在禁用时让位，`[isEnabled]: 'omit'` 的作用相反。只有条件互补且层叠等价时才能互换。正向条件可用默认省略、命中后提供值来表达，例如 `atom('omit', { [isInFlowItem]: value })`。若 value 也有状态，所有内层分支都必须受外层约束。媒体查询可以正向包住状态值，不能直接拼进 `:not()`。对无法表达的排除条件应提供明确诊断。

## 改动前结构

结构树以 Git HEAD `353c382b` 为基准。工作区已有尚未提交的 Atom 编译器，当前 atom 读取 options.if 和 options.when，Token 使用 when，margin 也单独接收 when。下表标为新增的文件已在工作区存在，施工时直接修改，沿用已验证的编译和求值能力。

```text
src/style-system/rule.ts【文件】导出 omit 对象并登记声明
src/style-system/token/args-parser.ts【文件】解析 Token 定义的状态
src/style-system/token/core.ts【文件】维护变量选项与派生关系
src/style-system/token/css.ts【文件】衔接 Token 与变量定义
src/style-system/token/compilation.ts【文件】处理变量引用的省略条件
src/style-system/token/declare.ts【文件】发布变量定义和状态
src/style-system/compiler/rules-to-style-nodes.ts【文件】识别声明与间距项的省略对象
src/style-system/pieces/mixins/margin.ts【文件】由 margin 组装流内及状态规则
src/components/kits/Button/Button.style.ts【文件】向 margin 传递 plain 排除状态
src/components/kits/Heading/Heading.style.ts【文件】向 margin 传递标题等级
src/components/kits/Text/Text.style.ts【文件】只为部分宿主设置间距
src/style-system/token/args-parser.test.ts【文件】核对状态覆盖
src/style-system/pieces/mixins/margin.browser.test.ts【文件】验证流内间距
Architecture.md【文件】描述组件与样式系统
src/style-system/architecture.md【文件】描述样式编译链路
src/style-system/docs/样式系统API参考.md【文件】说明样式值与变量的调用
```

## 目标结构

```text
src/style-system/atom.ts【新增，文件】atom 直接接收默认值和可选状态表
src/style-system/value-state.ts【新增，文件】parseValueState 为 Atom 与 Token 归一条件，校验省略所在的状态
src/style-system/rule.ts【更新，文件】明确声明值位置的关键字语义，退出旧对象出口
src/style-system/token/args-parser.ts【更新，文件】parseTokenArgs 从 options.state 解析状态
src/style-system/token/core.ts【更新，文件】Token 类型、读取和派生定义统一使用 state
src/style-system/token/css.ts【更新，文件】将 Token 的状态交给变量定义
src/style-system/token/compilation.ts【更新，文件】在同主体消费者处应用省略条件
src/style-system/token/declare.ts【更新，文件】发布变量状态时区分取值与省略，覆盖回调返回 undefined
src/style-system/compiler/rules-to-style-nodes.ts【更新，文件】在属性和可拆分间距项位置区分省略与普通值
src/style-system/compiler/style-nodes-to-content-nodes/atom.ts【新增，文件】按状态表展开声明并保留同源求值，退出 if 处理
src/style-system/pieces/mixins/margin.ts【更新，文件】margin 接收单值，负责流内限制和倍率换算
src/components/kits/Button/Button.style.ts【更新，文件】用 Atom 表达 plain 让位，Token 使用 state
src/components/kits/Heading/Heading.style.ts【更新，文件】用 Atom 表达各级标题的双值间距
src/components/kits/Text/Text.style.ts【更新，文件】默认省略，仅特定块级宿主获得间距
src/style-system/atom.test.ts【新增，文件】验证公开调用、状态输入和关键字边界
src/style-system/token/args-parser.test.ts【更新，文件】验证 undefined 如同缺键，保留之前的有效状态
src/style-system/test/Atom条件值的编译与撤销.test.ts【新增，文件】验证惰性求值、回调和撤销
src/style-system/test/Atom条件值的层叠与组合.browser.test.ts【新增，文件】验证去掉 if 后的条件交集和恢复
src/style-system/pieces/mixins/margin.browser.test.ts【更新，文件】验证单值入口、倍率与外部间距
Architecture.md【更新，文件】记录组件调用和样式系统的职责边界
src/style-system/architecture.md【更新，文件】记录共享状态解析与按位置省略的执行链路
src/style-system/docs/样式系统API参考.md【更新，文件】展示三种调用和关键字的生效位置
```

## 执行链路与输出

```mermaid
flowchart TD
    A["调用 atom 或 token"] --> B["共享状态解析，保留延迟值"]
    B --> C{"消费位置"}
    C -->|margin| D["TS 函数返回流内 margin-block 声明"]
    C -->|普通声明或算式| E["编译器访问当前声明"]
    D --> E
    C -->|Token 定义| F["建立变量与消费者关系"]
    F --> E
    E --> G{"当前值的语义"}
    G -->|默认省略| H["只保留有值的状态"]
    G -->|状态省略| I["排除命中该状态的声明贡献"]
    G -->|普通取值| J["保留值和条件"]
    H --> K["输出 CSS，浏览器按层叠取值"]
    I --> K
    J --> K
```

Button 的输出只在流内且非 plain 时贡献半倍基础外边距。Text 默认无外边距声明，原有块级条件成立时使用一倍。Heading 输出对应级别的上下间距。声明退出时其他来源自然生效，Token 仍由原地址提供变量，最后一个消费者退出才撤销按需定义。

## 施工步骤

施工前运行以下命令。

`bun run scriptkit:check-plan-doc docs/plans/261224_JSS的Atom与Token状态写法及omit关键字.md`

1. **先固定用法和反例。** 以当前工作区为基线记录 Button、Heading、Text 和变量消费者的浏览器结果。先写目标语法的行为测试，区分入口不接受、取值错误、误删声明三种失败。核对全项目调用和公共导出。
2. **统一状态解析与省略语义。** 让两个构造入口共享状态表，迁移变量派生、状态读取和 AST 中的省略判断。按缺键处理 undefined 状态项，保留与状态表无关的 Token 声明身份。用直接声明、计算、延迟回调、Token 及简写的对照用例确认关键字没有污染普通数据。
3. **迁移 Mixin 和调用方。** 用单值入口表达三类组件间距，逐个替换正向条件，核对层叠权重。以 `margin(atom(0.5, { hover: '2rem', plain: 'omit' }))` 检验混合值。倍率转换的内部做法留给实施验证，不预设新增公共映射 API。若只能通过提前求值或整体乘上长度实现，停止并重新设计这一段。
4. **更新 Architecture。** 按实际实现更新 Architecture.md 和 src/style-system/architecture.md 的目录、文件职责、依赖关系和执行链路。
5. **完成全项目核查。** 按类型和引用追查旧写法，更新 API 参考、样式指南、组件示例和测试。核对每个旧入口的消费者均已迁移，再执行完整回归和独立复核。

## 验收要求

- **入口。** 从公开入口编译文首示例，无须导入 omit。验证快捷名、计算属性、显式选择器、Map、条目、回调及同名覆盖。旧包裹和错误快捷名不能被静默忽略。
- **关键字。** 用缺键、显式 undefined、零和 'omit' 四组输入对照原生 CSS。验证同名覆盖、继承和回调，缺键与 undefined 必须一致。plain 与 hover 同时成立时，前两组保留 hover，'omit' 组读取外部低权重样式。切换并恢复状态，核对 CSS 引号文本和格式化数据没有被误删。
- **条件。** 逐项切换 ready、主题、禁用、悬停、plain 和媒体条件，检查交集、退出与恢复。外层不成立时内层状态不能生效。不得通过删掉原正向条件测试来完成迁移。
- **间距。** Chrome 实测 Button、Heading、Text、脱流元素、Flex 和 Grid。核对数值倍率、双值长度、混合状态和默认 gap。普通流的边距折叠与布局容器的重置保持不变。
- **编译。** 交换操作数、重复引用同一 Atom、交叉独立条件、移入 Token 和重新编译。每条原声明中的生产器每次编译只读取一次，回调收到已求值的基础值，循环输入能终止。检查变量继承、覆盖、按方向省略、替换和撤销。
- **Architecture 验收。** 核对 Architecture.md 和 src/style-system/architecture.md 与实际目录、文件职责、依赖关系和执行链路一致。
- **全项目。** 逐项核对公开类型、业务引用、文档示例、两级 Architecture 与实际运行链路。类型检查、完整单元测试、Chrome 测试、ScriptKit 的 Check Plan Doc 和 Check Plan Result 均须通过。具体反例未解决时不得以测试总数放行。

实施后运行以下命令。

`bun run scriptkit:check-plan-result docs/plans/261224_JSS的Atom与Token状态写法及omit关键字.md`

## 分工与审查

遵循[仓库入口](../../AGENTS.md)、[任务分工](../../../ai-rules/rules/Agent-Crew-业务军队/规则.md)、[第一性原理](../../../ai-rules/rules/Code-第一性原理.md)、[行为测试](../../../ai-rules/rules/Code-如何编写测试/规则.md)和[落地契约](../how-to-apply-plan.md)。负责人核对可观察行为和最终差异，独立执行者实施，独立审查者从原始需求复核计划及结果。实施记录在开工后单独维护。

初稿经独立复核，随后按用户补充区分 undefined 缺键和显式省略，修正结构树基准及检查命令。审查确认需要覆盖全项目迁移、关键字位置和正向条件的等价性。当前没有待裁决的公开语法问题。尚待实证的是混合倍率如何保留延迟求值，以及正向条件迁移后是否保留原有权重。任一反例会阻断对应实现的验收。本计划不代表代码已经修改或验收。
