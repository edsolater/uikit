# UIKit 全量迁移到 Token 条件值与实例环境

**审阅稿，尚未施工。** 本计划负责[全局图](#全局图)中的全仓清点、供值与消费迁移、最终验收。承接 [Token 与 Atom](261227_Token与Atom在定义时将State转为值表达式.md)、[Condition Token](261227_ConditionToken按扫描目标提供浏览器原生状态.md) 和 [Button 试点](261227_Button直接提供样式环境与简化声明.md)。交付给组件作者和使用者的结果是原有状态能进入、切换、退出，作者能直接看出值由谁提供、在哪里生效。

基线 `c372188f` 的全量单测 1,004 项通过，浏览器 797 项中 69 项失败，涉及 24 个文件。Grid 窄屏仍有三列，Board 切换材质后背景没变。失败数和漏迁数不能互相替代。无测试的分支也可能丢失，交互失败需逐项定位。

## 全局图

```text
上游试点 → 清点全仓每条状态的来源、作用位置和预期变化
  ├─ Props / Variant / Status / 插件交互 → 实例环境 → 当前元素与后代读值
  ├─ 浏览器原生条件 → 消费位置供值 → Token 调用或 State、Atom 简写
  └─ 结构、伪元素、整条声明的适用范围 → 规则地址
三路汇合 → 检查生成的 CSS → 浏览器实测 → 全库验收与公开入口交付
```

范围包括 UIKit 仓库内全部 Kit、插件、共享样式、内置示例、测试和现役用法说明。Menu 组件与 menu 插件均纳入核查，只处理迁移相关问题。外部业务项目不动。保留 Kit 身份、默认宿主、Props、Controller、交互、原生与无障碍语义。此前对 Modification、声明绑定、Group Hover 的讨论没有授权重构这些机制。

## 以 Button 为作者写法的验收样本

[Button 根节点](../../src/components/kits/Button/Button.tsx#L81)直接提供已经解析的输入。以下节选保留了三种不同的退出行为。

```tsx
style={declareTokenStyles({
  appearance: selectedVariants.appearance,
  size: source(selectedVariants.size, size => size ?? contextSize.default),
  loading: source(statusSources.loading, busy => busy ? 1 : 0),
  disabled: source(statusSources.disabled, disabled => disabled ? 1 : undefined),
})}
```

- 可直接传递的 Source 原样传。仅在转换值或处理明确默认值时用 `source`。尺寸缺省采用本组件约定，loading 结束显式给 0，disabled 解除覆盖后仍能命中原生 fieldset。逐字段确定契约，不能把这些默认行为复制到所有组件。
- 实例环境用已登记的完整 Name 作对象键。保留语义 `name` 和生成器前缀。禁止手写 Token 的 `--名称` 或拼装 `var(...)`。不引入整组环境包装函数、逐项元组、额外派生 State 或通用 Kit 注入层。已有 DOM 描述照常输出，不从 `attr()` 或描述属性选择器读回组件已知的环境。
- 在所属 `.style.ts` 声明局部环境并说明职责、值域和作用位置，共享定义从公开入口复用。一个环境只登记一次，Name 与 cases 共用名称空间，冲突立即报错。同义复用，独立意义独立命名。Context 是普通 Token 的用途，Condition Token 复用同一协议。
- [Button 样式](../../src/components/kits/Button/Button.style.ts#L100)用 `buttonToken('999px', { state: { plain: 0 } })`，光标用 `atom('pointer', { loading: 'progress', disabled: 'not-allowed' })`。已有简写优先。保留对象字面量和 Mixin 分工，避免每个状态各写一条 rules。表达式可直接引用、调用或按范围选值。State 只在构造时解释，不恢复旧路径解析或兼容表。
- 后代只读需要的信息，如 Icon 读排版建议。未提供时遵循声明位置与继承规则，显式 0 覆盖外层，撤销后恢复下一有效来源。实例 `Token.set` 仅作用于当前实例，不写共享默认值。

**同名不一定同义。** [Board 的 soft](../../src/components/kits/Board/Board.prop.ts) 表示材质，[共享 soft](../../src/style-system/pieces/tokens/context.ts#L19) 已指向强调程度。不能直接写 `state: { soft: … }` 或重复注册。给材质独立 Name，使用完整键下的枚举映射或无冲突的分支别名，保留外部 Props。验收时分别切换材质和强调，另一项应保持原值。

## 改动前结构

```text
Architecture.md【文件】记录 Kit 与样式系统的现有接入路径
src/style-system/architecture.md【文件】记录 Token 注册、扫描与 CSS 输出链路
src/style-system【目录】提供条件值、环境和通用样式，未知条件可能被跳过
src/components/kits【目录】Button 已直接供值，其他组件仍混用旧声明和环境名
src/components/plugins【目录】焦点、弹层、菜单及布局插件仍有旧条件键
src/app【目录】库内示例保留旧响应式样式和内部模块引用
docs/style【目录】说明 Token 定义与组件样式写法
```

## 目标结构

```text
Architecture.md【更新，文件】标明实例环境、原生条件和组件样式的交接
src/style-system/architecture.md【更新，文件】说明条件来源与名称登记的调用链路及未解析键的检查位置
src/style-system【更新，目录】核实共享环境及 Mixin 依赖，为未命中键提供测试证据
src/components/kits【更新，目录】由组件提供实例环境，样式消费简写，测试覆盖状态切换和继承
src/components/plugins【更新，目录】在实际作用元素接入交互状态，保留浏览器和结构规则
src/app【更新，目录】迁移库内示例的旧条件消费并用公开入口验证组合效果
docs/style【更新，目录】用实际迁移案例说明条件值与规则地址的选择
```

目录代表排查范围，按证据改动命中点。组件与插件从样式系统公开入口取得能力，迁移涉及的跨领域调用只经 index 交互。包括 Flex、Table、ExampleDashboard 测试中直接依赖 `token/css` 的三处引用。同步核对受影响组件的说明、示例和领域架构。

## 施工步骤

`bun run scriptkit:check-plan-doc docs/plans/261227_UIKit全量迁移到Token条件值与实例环境.md`

1. **冻结基线并清点。** 全仓追踪 Token 工厂、State、Atom、Mixin、别名、展开对象、计算键和延迟返回值。另查合法名称的实际供值、原始 CSS 变量读写和 data 属性回读。按“文件与位置 → 旧条件 → 来源与目标元素 → 迁移决定 → 命中及退出证据”逐条记录。把 69 项失败逐一关联到复现与原因，保留原断言。
2. **先验证漏检能被发现。** 在 [条件值构造](../../src/style-system/token/value-state.ts#L54) 实际查找名称的位置，用测试期观测记录未命中键、调用来源和入口。用普通未知键、`&[...]`、`@media`、展开或计算键作反例，证明无警告时也能检出。独立加载入口、再组合加载，核对注册顺序和打包裁剪。诊断不得改变生产求值，负例测试单列。静态清单未执行到的条目补触发或逐项给出证据。
3. **先贯通三类代表场景。** Board 在根节点提供材质和尺寸，切换背景、间距并观察相邻实例。Input 分开处理 invalid、原生禁用和可见焦点，验证组合优先级与退出。Grid 用浏览器宽度条件验证窄屏退列、固定布局和恢复。单个值随条件变化可用条件 Token，整组规则或声明是否存在由规则地址控制。禁止把选择器直接塞进 State，或假设无 else 等同撤销声明。三个样本先审作者写法，再查输出与浏览器。
4. **按依赖覆盖其余消费端。** 先核对共享主题、减弱动效、尺寸、焦点和布局 Mixin，再处理 Text、Heading、表单、Table、Tab、StatusLight、GraphCanvas 等全部 Kit。核查 focusable、Popover、flow、menu、link、拖放示例与 Dashboard，追到实际宿主，包括 portal、后代和伪元素。区分自身焦点、区域焦点、可见焦点以及原生与 ARIA 禁用。保留必要的媒体、支持性和起始样式规则。逐组验证真实操作、退出和跨实例隔离，清单覆盖测试未失败的组件。
5. **更新 Architecture。** 按实际实现更新项目与样式系统架构，逐项核对受影响的领域文档、公开用法及运行链路。实施详情按[落地契约](../how-to-apply-plan.md)单独记录。
6. **在同一最终版本验收。** 完整重跑下列命令，交由独立复查者从原要求和实际差异核对审计证据，再运行 `bun run scriptkit:check-plan-result docs/plans/261227_UIKit全量迁移到Token条件值与实例环境.md`。提交复查证据后不得有失败或待核实项。

## 验收要求

- `bun run type-check`、`bun run test:unit`、`bun run test:browser` 全部通过。全库不加路径过滤，不能跳过、删除、放宽断言或缩小发现范围来消除失败。对照基线说明数量变化，检查未处理异常和 CSS 解析提示。独立问题也须归因，超出授权时说明阻断，不能宣称完成。
- 生产消费未解析状态为零，未核实条目为零。测试中专门证明非法输入的负例应继续成立。即使键能解析，也要验证提供者存在、计算值正确、条件能退出、没有意外继承。真实浏览器覆盖独立和组合使用、内外层同名、显式 0、撤销及后代。
- Button 的 plain 圆角、间距让位、loading 与 disabled 优先级、原生禁用和实例隔离持续成立。具名打包仍能使用快捷名称。Architecture 与实际目录、文件职责、依赖关系和执行链路逐项一致。

## 审计

- 需求覆盖｜对照全部消费清单、原 69 项失败、补充用例和全量报告，核查 Kit、插件、示例、共享样式及入口｜有未核实状态、遗留失败、缩小测试范围或只验收 Button
- 改动授权｜从实际差异核对每个新增机制、语义名称、组件契约和测试期望，逐一对应迁移需要｜擅删 Name、修改无关交互或外部业务、扩张成 Modification 或 Kit 重构
- 作者写法｜逐份查看根节点、样式声明与消费端，和 Button 正例对照，反查手写变量、属性回读、重复包装与逐状态登记｜以模板或 HTML 中转环境，或已有简写仍绕道
- 静默跳过｜对照静态清单、查名失败记录、负例、打包 CSS 与浏览器状态切换｜无警告的旧键未被发现、同名误命中、缺少提供者或退场后残留

## 审查与分工

[UIKit 入口](../../AGENTS.md)与[共享入口](../../../ai-rules/AGENTS.md)规定阅读和权限边界。按[统一分工](../../../ai-rules/rules/Agent-Crew-业务军队/规则.md)独立复查，按[第一性原理](../../../ai-rules/rules/Code-第一性原理.md)核对新增机制。授权施工后，实施者按[Kit 公约](../guide/Kit公约.md)和[样式写法](../style/样式文件写法.md)逐项迁移，验收者从用户操作反查代码。

独立复核确认范围和验收路径覆盖原要求。反向审计以两个反例检验方案。只检查控制台会漏掉 Grid，照搬 Button 的 loading 默认值会覆盖本应继承的环境。两者均列为不通过。具体失败归因与动态键覆盖待施工验证，不能据此提前认定可交付。
