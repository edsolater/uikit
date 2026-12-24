# JSS 编译器支持 Atom 条件值

Button 仍然调用 `margin(0.5, { when: { plain: omit } })`。普通流内的按钮取一半基础外边距，plain 或脱流时由外部样式决定。换成颜色或透明度，样式作者也能把条件直接写在值上。

```ts
rules('.Notice', {
  color: atom('black', { if: '&.ready', when: { darkTheme: 'white', plain: omit } }),
})
```

未就绪时，即使处在暗色主题也沿用外部颜色。就绪后默认黑色、暗色白色，plain 时仍让位。换掉主题或移除条件后，浏览器应立即回到相应的颜色。

本计划负责[全局图](#全局图)中从条件值进入 JSS 到浏览器应用声明的区段。上游[组件默认 Margin 与布局 Gap](261223_组件默认Margin与布局Gap.md)交付组件间距约定。第一阶段在 `353c382b` 统一了 margin 调用。第二阶段以该提交为改动前基准，已有未提交实现，现补记设计决策并开展底层验收。**状态为实施中，待审阅。** 本计划承担编译器验证和既有组件间距回归。[childMargin](261224_childMargin控制子项外边距.md) 另管父容器对子项的处理，仍为待办。

## 全局图

```mermaid
flowchart LR
    A["组件样式表达用途"] --> B["margin 换算倍率并提供流内条件"]
    B --> C["Atom 携带默认值、if 和 when"]
    D["颜色、透明度等直接赋值"] --> C
    C --> E["编译器在消费位置展开声明"]
    C --> F["作为 Token 基础值或状态值"]
    F --> G["Token 确定变量声明位置"]
    G --> E
    E --> H["浏览器按条件与层叠取值"]
    H --> I["组件间距与主题反馈"]
```

## 决策与边界

用户要求“值包含条件”“Atom 应该跟 token 坐一桌”，且 if 在整个 Atom 内生效。Atom 与 Token 都是 JSSValue，都能直接赋值、参与运算或从生产器返回。Atom 只贡献当前声明的值。需要名称、独立变量地址、实例覆盖或 modify 时仍使用 Token。

第一阶段的 Mixin 同时拼装流内选择器、排除条件和嵌套 Rules。继续沿用这套做法，颜色和计算函数就要重复理解规则结构，乘积中的条件也无法由外层声明统一处理。第二阶段让编译器直接识别 Atom。Mixin 只表达间距用途。业务调用、倍率、主题基准和现有布局行为保持不变。

显式 when 沿用 Token 的对象、条目、Map 和回调。条件键可以是快捷名、直接写的 CSS 条件或用 `stateCondition()` 定义的变量。omit 是状态值，匹配时连默认声明一起让位。默认值为 omit 时仅输出有值的状态。禁止用零值、unset 或额外变量模拟省略。媒体条件可以限定输出，沿用现有选择器排除能力，不能用媒体查询表达 omit 排除。

## 改动前结构

```text
src/style-system/pieces/mixins/margin.ts【文件】margin 计算倍率并组装状态 Rules
src/style-system/content.ts【文件】JSSValue 表达资源、运算及生命周期能力
src/style-system/index.ts【文件】导出样式值、Token 与 Mixin
src/style-system/token/core.ts【文件】Token 拥有状态输入类型和变量身份
src/style-system/token/args-parser.ts【文件】parseTokenArgs 单独展开并归一状态
src/style-system/compiler/contracts.ts【文件】JSSStyleNode 保存声明位置和内容
src/style-system/compiler/style-nodes-to-content-nodes/node-compilation.ts【文件】visitContent 解析生产器、依赖和 Token
Architecture.md【文件】项目级样式系统边界
src/style-system/architecture.md【文件】样式编译链路
src/style-system/docs/样式系统API参考.md【文件】样式输入与变量用法
```

## 目标结构

```text
src/style-system/atom.ts【新增，文件】atom 构造 JSSAtom，保存默认值、整体条件和状态
src/style-system/content.ts【更新，文件】JSSValue 与 isJSSContent 接纳 Atom
src/style-system/index.ts【更新，文件】公开 atom 和类型
src/style-system/value-state.ts【新增，文件】parseValueState 统一条件归一与同名覆盖
src/style-system/token/core.ts【更新，文件】复用状态类型，保留 Token 公开类型及变量身份
src/style-system/token/args-parser.ts【更新，文件】parseTokenArgs 委托共享状态解析
src/style-system/compiler/contracts.ts【更新，文件】JSSStyleNode 保留计算分支选中的输入
src/style-system/compiler/style-nodes-to-content-nodes/node-compilation.ts【更新，文件】visitContent 识别 Atom 并定位实际输出
src/style-system/compiler/style-nodes-to-content-nodes/atom.ts【新增，文件】expandAtom 展开声明并组合运算条件
src/style-system/token/declare.ts【保留，文件】维护变量定义、基础输出和来源关系
src/style-system/pieces/mixins/margin.ts【更新，文件】margin 将倍率与流内条件交给 Atom
src/style-system/atom.test.ts【新增，文件】检查值组合、条件输入和变量输出
src/style-system/atom.browser.test.ts【新增，文件】检查状态交集和顺序
src/style-system/test/Atom条件值的编译与撤销.test.ts【新增，文件】核对跨轮次求值、登记和撤销
src/style-system/test/Atom条件值的层叠与组合.browser.test.ts【新增，文件】核对主题、让位和公式的最终样式
Architecture.md【更新，文件】更新样式系统目录职责与 Atom、Token 的编译依赖关系
src/style-system/architecture.md【更新，文件】更新 Atom 与 Token 共享解析、分支输出的文件职责和执行链路
src/style-system/docs/样式系统API参考.md【更新，文件】公开条件、状态与组合用法
```

## 执行链路

```mermaid
flowchart TD
    A["rules 或计算函数接收值"] --> B["visitContent 读取当前输入或依赖"]
    B --> C{"当前值的身份"}
    C -->|普通值| D["沿用原输出"]
    C -->|Token| E["绑定变量并访问变量定义中的值"]
    E --> B
    C -->|Atom| F["先限定 if 并排除 omit 状态"]
    F --> G["默认值与状态值分别进入原声明位置"]
    G --> H{"还有未选值的操作数吗"}
    H -->|有| B
    H -->|没有| D
    D --> I["按来源和顺序输出 CSS"]
    I --> J["更新或撤销后重新编译现有来源"]
```

输出以实际属性或已有变量为单位。示例的 color 在 ready 内有黑色和暗色白色两种结果，两个结果都排除 plain。变量里使用 Atom 时，条件作用于变量定义，引用方继续读取原变量。同一 Atom 重复出现时沿用同一次选值。两个不同 Atom 即便用到相同选择器，也各自参与层叠。保留各操作数的状态组合，让浏览器按选择器优先级和源码顺序决定结果。

## 施工步骤

在补充测试前运行文档检查。

`bun run scriptkit:check-plan-doc docs/plans/261224_JSS编译器支持Atom条件值.md`

1. **确定值的边界。** 从公开入口创建普通、带 if 和带 when 的值，通过声明与计算消费。核对快捷名、显式条件、同名覆盖和非法输入。Token 与 Atom 均接受显式 CSS，未知快捷名仍然报错。
2. **让编译器负责条件。** 验证直接值、延迟值和嵌套值都能在实际声明处展开。按原始状态逐个算出期望，再比较交集、反向顺序和多个消费位置。若分支影响无关声明、重复调用生产器或丢失变量绑定，停止交付并定位原因。
3. **接回业务并复核生命周期。** 保留所有组件调用，核对倍率、状态和让位。通过独立来源替换、撤销、重复编译检查残留。对已落地部分按同一顺序复验，新增测试若发现问题，保留失败证据并区分测试假设与实际行为。
4. **更新 Architecture。** 按实际实现更新架构文档，在 Architecture.md 与 src/style-system/architecture.md 核对公开入口、编译器分派和变量职责，令 API 示例与实际行为一致。

## 验收要求

- **值的身份**　从公开入口直接传入声明、计算和 Token。查源码确认编译器主动识别 Atom。若仅靠 Mixin 预拼 Rules，或每个值都生成独立变量，即使画面正确也拒绝。
- **条件和省略**　Chrome 中穷举示例的就绪、主题、plain 组合及恢复过程。未就绪或 plain 时须读到外部低权重颜色。默认 omit 只在指定状态显示，零值必须可见。
- **条件解析**　比较快捷名、显式条件、Map、重复条件及基于基础值的回调。未知快捷名、无法排除的媒体状态应失败，合法媒体条件应生效。
- **组合与层叠**　用独立的原生 CSS 或手算结果核对同一值复用、独立状态交集、共享状态和相反的声明顺序。同时命中前写的 .a.c 与后写的 .b 时，前者优先。交换操作数不能改变乘积。只有默认值正确也拒绝。
- **编译与归属**　跨编译波、重复编译、替换及撤销时检查产物、调用次数与其他消费者。来源撤销后不得复活。共享变量仅在最后一个消费者离开后退出。
- **变量边界**　测试 Atom 引用 Token、Token 默认值、状态回调和双操作数公式引用 Atom，核对变量名、条件位置和交集结果。原 Token、资源、修改和挂载回归必须通过。
- **业务回归**　查看 margin 源码并运行 Button、Text、Heading、Flex、Grid 和间距测试。流内倍率、plain 让位、脱流排除、标题分级与布局间距均须保留。

- **Architecture 验收。** 从组件与公共入口双向追到实际编译声明，逐项核对 Architecture.md 和 src/style-system/architecture.md 与实际目录、文件职责、依赖关系和执行链路是否一致。通过类型检查、完整单元与 Chrome 回归后再核对原要求。任一反例未解决时保留未通过状态，禁止用测试总数抵消失败。

用结果检查复核本阶段。

`bun run scriptkit:check-plan-result docs/plans/261224_JSS编译器支持Atom条件值.md`

## 分工与审查

遵循[仓库入口](../../AGENTS.md)、[任务分工](../../../ai-rules/rules/Agent-Crew-业务军队/规则.md)、[第一性原理](../../../ai-rules/rules/Code-第一性原理.md)、[测试规则](../../../ai-rules/rules/Code-如何编写测试/规则.md)和[落地契约](../how-to-apply-plan.md)。负责人亲自编写和运行测试。独立检查者从用户用途复核计划及最终差异。ScriptKit 复核者独立核对结果。计划按实际时间补写，验收不追认事前审查。未决项是交集、跨轮次和撤销能否全部通过加强测试。测试不绑定内部节点数量、私有字段或 CSS 缩进。
