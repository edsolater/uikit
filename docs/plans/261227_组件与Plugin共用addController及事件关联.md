# 组件与 Plugin 共用 addController 及事件关联

保存按钮已经声明 `onClick`。使用者通过 `ref` 取得组件 Controller 后，希望调用 `controller.click()` 就能走一次真实的点击流程。接入 focusable 的卡片也应能通过同一个实例的 `focus()` 获得焦点。调用方无需再交付一份动作表。

[规划全局图](#规划全局图) · **状态**　Kit 改名已实施。本轮已授权实施 Plugin 注册与外部事件默认关联。寻址、命令表达式和新增组件均不在范围内。

## 规划全局图

```text
[Kit 实例创建] → [宿主成员注册] → [实例控制] → [实际行为与通知]
                    ↑       ↑
           组件与插件声明   外部 on 默认成员
Plugin 配置 → return → 配置者取得 Plugin Controller
            → addController → 宿主成员注册
```

本轮负责宿主成员注册和外部事件关联。沿用[实例字段控制](261203_Kit通用Controller与字段按需启用.md)的稳定对象与[共享最终 Props](261227_use函数共享最终Props与快捷键动作更新.md)的读取边界。声明式输入交给 addProps，指令式成员交给 addController。Plugin 的返回值独立交给配置者，只有主动登记的成员才由组件交付。

## 改动前结构

```text
src/components/【目录】组织组件、插件及宿主声明。
  tools/kit/kit.ts【文件】创建带 props(key) 的实例，用 exposeController 加入自有成员。
  tools/propsDeclaration/plugins.ts【文件】展开 use，按需给配置函数提供本层最终 Props 的 Promise 代理。
  plugins/tools/createInactivePlugin.ts【文件】将 addProps 声明和 pluginCore 返回的控制器分开，readPlugin 只取声明。
  kits/Button/Button.tsx【文件】在内部 Piv 上配置 clickable 并把 onClick 转成 on.click。
  Piv/Dode.tsx【文件】bindDodeEvents 在实际节点消费合并后的事件列表。
  plugins/kits/【目录】交互插件通过返回值交付配置者控制能力。
  tools/propsDeclaration/【目录】组织宿主声明来源和替换关系。
  kits/【目录】组件通过旧入口提供自有成员。
Architecture.md【文件】描述现有 Kit 和 Plugin 的控制接口。
```

Kit 外层读取不到 Button 后来补到 Piv 的事件。单读合并后的 on 也只会得到监听声明，可能包含多条回调和选项。调用焦点回调无法使元素获得焦点。保留现有 Props 代理的职责，避免为读取成员额外等待、配置插件或消费字段。

## 目标结构

```text
src/components/【目录】组织组件、插件及宿主声明。
  tools/kit/controllerMembers.ts【新增，文件】登记外部默认操作和显式成员，按注册顺序覆盖与撤回。
  tools/kit/kit.ts【更新，文件】让组件和宿主接入共用同一实例的成员登记入口，保留属性描述符及 props(key)。
  plugins/tools/createInactivePlugin.ts【更新，文件】向 pluginCore 提供 addController，随 plugin 保存独立的宿主登记声明。
  plugins/kits/【更新，目录】由 clickable 和 focusable 主动登记宿主操作，复用现有 Task。
  tools/propsDeclaration/【更新，目录】随当前 use 声明传递登记来源，保留替换与清理关系。
  Piv/Dode.tsx【更新，文件】只向声明者交付实际根元素，保持原有事件绑定顺序。
  kits/【更新，目录】Button、Input、Field 用新入口交付自己的成员。
  kits/Button/Button.tsx【更新，文件】使用 addController 登记按钮状态，保留内部 Piv 的点击声明。
  tools/propsDeclaration/plugins.ts【更新，文件】展开插件时保留当前宿主登记来源。
Architecture.md【更新，文件】记录组件注册、插件接入、根节点事件关联的职责边界。
```

## 施工步骤

1. **统一命名。** Kit 上下文、三个组件、测试、Kit 参考及 Controller 指南改用 addController，保留在读取子内容前登记的约定。类型与实例回归通过后再推进新行为。
2. **共用登记入口。** 建议组件直接登记，Plugin 配置时只记录成员，随声明接入目标实例时才登记。裸 plugin 和完整配置结果走同一路径。嵌套 use 只转交显式声明。替换时撤回对应来源，不能清空其他来源。核对无 Kit 的独立 Piv 仍可使用 Plugin。未登记的 Plugin 返回成员仅交付配置者，宿主无法通过注册入口取得。
3. **自动关联与覆盖。** Kit 在本实例输入端最先登记外部 on 和 onXxx 对应的默认方法。业务回调保留参数和最新来源，原生 click、focus、blur 操作实际根节点，Dode 只交付元素，不在监听绑定时抢占成员。其余事件按原回调契约传参，不伪造浏览器事件。组件和 Plugin 此后依实际登记顺序覆盖同名成员，不按来源分配优先级。切换插件只撤回旧来源，显露仍有效的前一项。每个组件只认自己的输入和明确登记，不收集子节点或子组件行为。
4. **更新 Architecture**。按实际实现更新 Architecture.md。改名同步入口，后续接入完成后补齐根交接、插件作用域与事件清理路径，更新 Plugin 参考和公开类型。

`bun run scriptkit:check-plan-doc "docs/plans/261227_组件与Plugin共用addController及事件关联.md"`

## 验收要求

- 核对 Architecture.md 与实际目录、文件职责、依赖关系和执行链路的一致性，逐条追踪 Kit 创建、Plugin 登记与根事件绑定。

- 改名后 ref、函数式 children 和 useController 保持同一对象，字段读写、Field 的 id、Button 与 Input 状态操作不变。现役入口无旧名。
- 分别通过裸插件、完整结果、函数 use、嵌套 use 验证主动登记。仅 return 的成员在插件端可用，宿主读不到。替换、卸载后旧成员不残留。检查已声明成员的基本类型匹配，动态成员允许宽松访问，无须推导插件全集。覆盖同名多次再逐层撤回，检查最新回调与上一有效成员。
- 浏览器验证 Button 的点击只通知一次，禁用时不执行。焦点以实际活动元素为准。替换监听后只执行当前回调，移除后不误删显式方法。子节点监听不泄漏给外层。对照 Architecture.md 逐条核实实际调用链。

## 分工与裁决

按[仓库入口](../../AGENTS.md)、[统一分工](../../../ai-rules/rules/Agent-任务分工.md)、[Crew 交接](../../../ai-rules/rules/Agent-Crew-业务军队/规则.md#交清任务后由执行团队推进)和[计划规则](../../../ai-rules/rules/Doc-_how-to-write-plan.md)，作者核对调用链和验证，独立检查者复核边界与反例。本轮已裁决注册顺序、子组件边界与类型要求，按上述验收推进。

## 审计

- 需求覆盖｜从 Button 内部 Piv、外部 use 和嵌套 Plugin 分别追到接收成员的实例与实际行为｜漏登记、重复触发或把通知误作动作
- 改动授权｜核对组件、插件、文档与测试差异｜夹带寻址、兼容别名或自动收集子组件操作
- 控制器隔离｜比对 pluginCore 返回、主动登记与宿主可见的成员，切换来源后重查｜自动并入整个 Plugin Controller、串宿主或残留旧能力
