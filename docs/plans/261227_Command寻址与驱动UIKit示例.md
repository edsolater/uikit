# Command 寻址与驱动 UIKit 示例

**首轮实现偏离组件职责，已暂停。用户自行回退 src，确认清理完成后再实施。** 本篇负责[规划全局图](#规划全局图)中的组件寻址、方法调用和 Example 实测。前一篇[组件与 Plugin 共用 addController 及事件关联](261227_组件与Plugin共用addController及事件关联.md)交付可操作的实例。本篇要让调用者无需持有实例引用就能操作页面。

## 调用者会怎么用

打开 [Button Example](../../src/components/kits/Button/examples/appearance-and-state.tsx)。点「通过按钮能力加载」，原有 onClick 会调用业务状态按钮的 setStatus。下面以该示例中的 Card 为例，假设它在根下可直接匹配，表中的别名已设置。Dashboard 中实际存在的外层路径由组件组合决定。

```ts
import { runCommand } from '@edsolater/uikit'

// 路线一，操作现有的两个按钮，走它们各自的点击逻辑
await runCommand('demo.start.click')
await runCommand('demo.stop.click')

// 路线二，直接操作业务状态按钮，参数按原方法顺序传入
await runCommand('demo.status.setStatus', ['loading', true])
await runCommand('demo.status.setStatus', { args: ['loading', false] })
```

这四次调用分两组演示。每次都应先观察结果，再做下一步。第一组验证原有点击流程，第二组验证直接调用同一个目标的业务能力。直接调用不会额外触发 start 或 stop 的点击通知。

| 现有组件 | 可选 name 别名 | 它贡献的内容 |
| --- | --- | --- |
| 外层 Card | demo | 这组按钮的共同上下文 |
| 业务状态按钮 | status | 提供 setStatus |
| 通过按钮能力加载 | start | 现有 onClick 已提供 click |
| 通过按钮能力结束加载 | stop | 现有 onClick 已提供 click |

这些别名只为说明调用方式。实施先在没有额外别名的现有示例上验证默认寻址，保留中间组件的实际路径。不得为了通过验收给每个 Example 手写路径映射。

最简单的情形是 UIKitRoot 直接承载 Card，Card 里有一个声明 onClick 的 Button。无需传 name，就能执行 `runCommand('Card.Button.click')`。即使分别补上 user 和 save 两个别名，原路径仍有效。

## 规划全局图

```text
组件组合 → Component Tree → 界面观测 → 人操作界面 → 原有行为 → 页面反馈
                  └→ 组件身份、父子关系、当前 Controller ↑
人或 Agent → runCommand → 从唯一 UIKitRoot 逐段匹配 → 调用方法
                 └→ 同步取得 TaskResult → 等待业务结果或处理异常
```

用户给出的完成标准是「通过命令也可以让页面运转起来」。组件是信息模块，界面和可调用能力来自对同一组合的不同观测。完整表达式才称为 Command。名称贡献地址片段，方法来自当前组件的 Controller。一次调用可以影响多个组件，这由原有业务行为决定。

## Controller 的能力边界

`Input.focus` 只表示调用 Input 当前公开的 focus。组件可以聚焦原生节点、打开编辑器或更新状态。具体回调由组件或 Plugin 实现，可以使用 DOM API。没有定义 focus 就按普通寻址失败处理。即便底层节点恰好支持 focus，也不能替它补上。显式公开的嵌套对象按普通成员规则访问，不为 dom 提供特殊出口。

- runCommand 只查组件关系和当前 Controller。禁止查询或操作 DOM、推断宿主标签、合成事件、模拟指针，也不能把这些逻辑搬进通用适配器。直接操作 DOM 仅可用于隔离实验，证明浏览器支持某项能力，不能作为命令验收证据。
- 先核对已有 on、组件方法和 Plugin 的注册。外部 on 自动登记在先，组件及 Plugin 用 addController 分次贡献方法，后注册覆盖，撤回后恢复。Plugin 返回的 Controller 保持独立。若类型要求每次提交完整集合，修正注册参数的约束，保留已声明成员的基本类型检查。禁止用 Object.assign 修改已有 Controller 来绕过。
- 从组件的日常用途判断欠定义。即使不调用 runCommand，直接拿到 Controller 的人也应需要这项操作。让界面事件与指令式操作共享组件行为，区分通知回调与状态变更。缺少有用方法时在能力所属处定义，缺少入口时记录缺口，不能用测试专用方法凑覆盖率。

### 首轮偏差与重新实施的取舍

| 对象 | 重新实施时的判断 |
| --- | --- |
| controlField、controlTrigger | 舍弃通用节点代理、改 value 后派发事件和批量绑定 click、focus、blur。核对 focusable、typeable、clickable 已有能力及其真正的宿主，不能把内部节点的全部方法提升给组件 |
| Input、TextArea、NumberInput | 评估聚焦、失焦与设值。受控值、只读、禁用、校验及通知次数遵循各自契约。数值编辑另有草稿、步进和提交，核对现有逻辑后决定公开哪些操作 |
| Select、Checkbox、Details、Help | 分别核对选项选择、勾选与切换、展开收起、帮助显示隐藏。Label、Link 先查已有行为。以上是候选能力，不预定统一方法表 |
| Menu、Popover | 选择与关闭由菜单定义，不能要求调用者知道内部按钮。独立使用插件时按角色向宿主登记已有能力，核对浮层触发端与正文端的职责 |
| DragAndDrop | 撤出为验收增加的 dragTo、dropAt、dropPoint、cancelDrag 和模拟 PointerEvent 的分支。另行核对拖动源、接收方及交付规则。没有语义入口就保留缺口 |
| Example | 保留原拖放、焦点、异步示例的 Piv 或原生按钮，不替换成 Container 或 Button 来取得地址。唯一根示例只处理与重复挂载直接冲突的部分，保留示范根职责的用途 |
| Dashboard、主题切换 | navigate 可与站内链接共用导航逻辑。setMode 应复用已有主题行为，不能只为可寻址而包装组件 |
| Foundation 与 Loop | 首轮通过全局序号和临时位置追踪改写 For、Show，并把 Loop 改用 For。重做时先从组件组合验证顺序，逐项证明跨层改动的必要性，保留重排、延迟插入与原有渲染语义 |

## 已确定的 API

从包入口直接调用 `runCommand(expression, options?)`。它是用 FNKit 的 `task()` 定义的任务，无需在渲染过程中取得 Hook，也无需持有组件引用。完整表达式用点连接名称和成员，不在字符串里解析调用代码。

### 参数列表是配置的简写

```ts
runCommand('Button.click')
runCommand('Button.setStatus', ['loading', true])
runCommand('Button.setStatus', { args: ['loading', true] })
```

第二个参数可以省略、传数组或传 `CommandOptions` 对象。当前只约定 `args?: unknown[]`。数组等价于 `{ args: 数组 }`，省略 args 表示零个实参。归一化一次后，按原顺序把每项交给目标方法。后两行完全等价。单个对象写作 `[{ name: 'Alice' }]`，单个数组写作 `[[1, 2, 3]]`。

### 执行与结果

```ts
const execution = runCommand('Button.click')
await execution
// 同一次执行也可以通过 execution.result 读取业务结果
```

每次普通调用默认立即启动，同步交付独立的 [TaskResult](../../../fnkit/src/task.ts)。`execution.result` 是 PromiseResultProxy，直接等待 execution 与等待它的 result 取得同一业务结果。沿用 Task 的状态、取消和异常机制。取消不承诺撤销已发生的界面行为。

寻址失败默认抛出异常。任务内部抛出的错误由 FNKit 转成拒绝，调用方可以用 `try { await runCommand('missing.click') } catch (error) { … }` 或 `runCommand('missing.click').catch(handleError)` 处理。仅同步调用不会直接抛出该寻址异常。业务方法抛错或异步拒绝同样传递给调用者。

## 从 Component Tree 寻址

Component Tree 提供唯一的组件层级。所谓 Command Tree 只描述观察这份组合时能找到什么。运行时不另建命令树、不枚举全部合法路径，也不从浏览器 DOM、选择器或无障碍树推断组件归属。没有 DOM 的组件可以有操作，多个 DOM 根也不会把一个组件拆成多个寻址对象。

**根与身份。** 应用同时只能有一个存活的 `UIKitRoot`。第二个根出现时由 UIKitRoot 自身报错，Command 不选择根。组件的 Kit 定义名天然参与寻址，大小写精确匹配。`name` 只补充别名，大写、小写是习惯，不强制。名称由一个或多个英文字母、数字、中划线、下划线或美元符组成，匹配 `[A-Za-z0-9_$-]+`。别名与定义名相同只计一个实例。保留 Checkbox、Select、TextArea 的表单名称和 label 的无障碍含义，不能把向内部宿主转发的同一字段误算成多个业务实例。

**执行时查找。** 从当前组件先找自身 Controller 公开成员，未命中才向下找组件。逐段消费表达式，遇到公开对象继续查它的成员，最后调用命中的方法并保留接收者。无需指定组件路径和成员路径的分界。内部组件也可达。原型链、方法试调用和执行结果都不作为探测手段。

### 路径与结果

| 调用 | 匹配结果 |
| --- | --- |
| `runCommand('Card.Button.click')` | 按定义名找到 Button。没有小写别名时，button 不匹配 Button |
| `runCommand('user.Button.click')` 或 `runCommand('Card.save.click')` | 父子两级的定义名与别名可分别混用，和 `user.save.click` 命中同一按钮 |
| `runCommand('Card.Button[1].click')` | 选当前层第二个 Button，即使每个按钮都另有别名 |
| `runCommand('Select.Menu.open')` | 如果确有可达的内部 Menu，就可调用它的 open。若 Select 的 Controller 也公开 Menu，则先取后者 |
| `runCommand('#save.click')` | 建议用 # 加组件 ID 直接定位实例，省略祖先段，再按相同规则查 click |

**最近者优先。** Card 同时有 focus 方法和名为 focus 的子组件时，`Card.focus` 调用自身方法。按逐段就近的理解，`Card.focus.click` 在已选方法上找不到 click 就报错，不回退到子组件。不能为了尝试另一条路线而先执行 focus。子组件仍可用其他名称或 ID 定位。

**层级与顺序。** 同层同名按当前组件出现顺序从 0 编号，插入、移除和重排后重新解释。索引按该段匹配的实例计算。同层的两个 Button 分别叫 save、cancel 时，Button[1] 与 cancel 指向同一个对象。

**首版建议，需用实际组合验证。** 向下查找时先看直接子级。若未命中，再按层寻找最近的匹配，让布局包装可以省略，也可显式写出 Flex 等中间段。只在最近匹配层计数。同层重名却省略索引时建议报歧义，重复 ID 也报错。ID 读取组件自身的 id 信息，不调用 document.getElementById。这些是实现提案，尤其要验证跨层省略是否会误命中其他分支。

格式错误、路径不存在、越界、歧义、终点不可调用或根已卸载时，错误指出表达式、失败段和原因，不触发业务动作。动态路径保留基本字符串检查，无需 TypeScript 枚举全部地址。此入口供应用内受信调用，不增加远程执行服务、命令面板或独立 Actions 表。

## 改动前结构

```text
src/components/tools/kit/【目录】管理组件实例与上下文。
  kit.ts【文件】kit 创建实例并接收 addController。
  kitContext.tsx【文件】provideKitInstanceContext 记录实例、Controller 和 parent，useKitInstance 读当前节点。
  controllerRegistry.ts【文件】getControllers 按定义查询带 ref 或通用函数式子内容的登记实例。
  controllerMembers.ts【文件】bindControllerMembers 维护当前有效成员。
  index.ts【文件】导出 Kit 的现有能力。
src/components/index.ts【文件】汇集公开组件能力。
src/components/kits/【目录】存放组件和相邻示例。
src/components/kits/Button/examples/appearance-and-state.tsx【文件】以局部 ref 实现按钮之间的控制。
src/components/kits/UIKitRoot/UIKitRoot.tsx【文件】以 contextRoot 开启根上下文。
src/components/kits/UIKitRoot/SPEC.md【文件】允许兄弟和嵌套根独立运行。
src/components/tools/kit/kitContext.spec.md【文件】记录现有上下文边界。
src/components/tools/kit/nestingLevel.test.tsx【文件】含嵌套根场景。
src/components/plugins/kits/【目录】提供交互能力及宿主接入。
src/app/example-dashboard/【目录】组织示例导航和展示。
src/app/example-dashboard/pages/ExampleDashboard.tsx【文件】通过链接切换示例和更新历史。
src/app/example-dashboard/pages/ExampleDashboard.browser.test.tsx【文件】验证目录和示例页的浏览行为。
src/app/example-dashboard/App.tsx【文件】在 UIKitRoot 内承载 Dashboard。
Architecture.md【文件】描述现有 Kit 实例和 Example 浏览链路。
```

祖先链无法从根向下找子组件。按定义查询会漏掉只有 onClick 的普通按钮，也不能表达同名组件的父子关系。FNKit 的 getByPath 读取已知对象路径，createPathCollector 收集属性路径，两者都不决定组件归属、顺序或歧义。

## 目标结构

```text
src/components/tools/kit/【目录】在现有实例边界交付寻址能力。
  kit.ts【更新，文件】kit 向已有实例交付定义名、当前 name、id 和同一 Controller。
  kitContext.tsx【更新，文件】在现有 KitInstanceNode 补齐向下访问、逻辑顺序和卸载清理，向调用者提供当前根。
  command.ts【新增，文件】用 FNKit task 定义 runCommand，归一化参数，按 ID 或路径查找并调用当前方法。
  index.ts【更新，文件】导出 runCommand。
  controllerRegistry.ts【文件】保留原有批量查询范围。
  controllerMembers.ts【文件】继续提供当前有效成员。
src/components/index.ts【更新，文件】经已有 src/index.ts 转交公开入口。
src/components/kits/【更新，目录】维护唯一根及已有组件的身份语义，按职责补齐具体组件的 Controller。
src/components/plugins/kits/【目录】按插件角色核对已有操作及向宿主注册的成员。
src/app/example-dashboard/pages/ExampleDashboard.tsx【更新，文件】导航操作与链接共用页面状态。
src/app/example-dashboard/pages/ExampleDashboard.browser.test.tsx【更新，文件】以原始示例逐项验证命令效果。
src/components/kits/Button/examples/appearance-and-state.tsx【文件】沿用现有点击逻辑，作为默认寻址的验收对象。
src/components/kits/UIKitRoot/UIKitRoot.tsx【更新，文件】负责唯一根约束，重复挂载报错，销毁后释放根。
src/components/kits/UIKitRoot/SPEC.md【更新，文件】用唯一存活根契约替换多根隔离约定。
src/components/tools/kit/kitContext.spec.md【更新，文件】说明组件关系、查找和根边界。
src/components/tools/kit/nestingLevel.test.tsx【更新，文件】将嵌套根隔离预期改为重复根错误，保留普通嵌套验证。
src/app/example-dashboard/【目录】以现有导航和示例验收公开能力。
src/app/example-dashboard/App.tsx【文件】保留现有应用根和业务组合。
Architecture.md【更新，文件】记录实装后的组件上下文、公开入口和调用链。
```

执行时从唯一 UIKitRoot 读取当前组合，每段先查当前成员再找子组件，终点使用当时有效的方法，将原始结果交还调用者。沿用外部 on 最早登记、后来覆盖、撤回恢复的行为。Plugin 自己返回的控制器保持独立。保留 ref、useController、getControllers 及其现有范围，不为 Command 扩大批量查询，不依赖 DOM 层级。

## 施工步骤

等待用户确认已回退 src。恢复时先核对 Git 跟踪与未跟踪文件、文档和旧验收记录。以回退后的源码为基线，旧版测试通过记录不计入新实现。

1. **补齐 Component Tree。** 从现有实例链验证父子关系、定义名、别名、ID、顺序和清理。由 UIKitRoot 接管唯一性，核对原先假设可同时挂载根的规范、测试、Dashboard 和缩略图场景，保留销毁后重新挂载。重复根必须在没有调用 Command 时就报错。
2. **跑通 Button 和内部组件。** 用默认名验证原 Example，再对照别名、索引、ID、Controller 优先和两组加载操作。覆盖没有 ref 的按钮、无 DOM 实例、内部组件与重排。若必须依赖 DOM 顺序、另建树、按挂载顺序误选或跳过层级后误命中，停止扩展并修正组件关系或查找提案。
3. **验证现役 Example。** 以 Dashboard 实际目录逐项盘点交互和可观察结果。用同一入口驱动导航及各示例，记录路径、参数、预期与实测。缺少组件能力时回到对应 Controller 核对，未覆盖项保留为未完成。
4. **更新 Architecture.md。** 按实际实现核对公开 API、跨层职责及清理路径，验证类型、单元和浏览器回归。

`bun run scriptkit:check-plan-doc docs/plans/261227_Command寻址与驱动UIKit示例.md`

## 验收要求

- 在底层节点支持操作、组件未提供对应成员的场景下确认命令失败且页面不变。再用无 DOM 的组件提供同名方法，确认仅调用一次。命令侧只通过公开入口执行，测试可以读取 DOM 观察结果。核对每个新增方法的归属、原有交互与命令结果，记录未覆盖的交互及原因。

- 从包入口直接调用 runCommand。分别从相同初态执行人工与命令两条路线，命令一侧不借助鼠标、键盘、DOM 选择器或测试直接调用 ref。记录 Button 加载出现与结束、通知次数和禁用行为。
- 覆盖现有可交互 Example。按实际功能观察焦点归属、输入值、菜单开合与选择、导航后的内容等。纯展示项标明无操作。只跑通 Button、返回成功或解析测试通过均不足以交付。
- 核对省略参数、数组与配置对象。验证后两种等价，单个对象、嵌套数组、参数顺序和方法接收者均正确。每次同步拿到独立 TaskResult，直接等待和读取 result 不重复调用。验证同步值、异步值、异常和拒绝。寻址失败时 await 抛错，catch 可处理，页面无误动作。
- 替换 Plugin 后只调用当前成员一次，撤回后原操作恢复。验证同名索引从 0 开始、表单提交和无障碍名称。
- 组件定义名与别名交叉调用，错误大小写拒绝。ID 直达与完整路径指向同一实例。核对透明包装、同层重名、跨分支、重排、卸载和动态改名。改变 DOM 挂载位置不改变组件归属。Controller 与子组件同名时就近执行，后续失败无回退副作用。
- 兄弟或嵌套的第二个 UIKitRoot 在挂载时报错，首根仍能工作。根销毁后旧路径失效，重新挂载可工作。
- 核对 Architecture.md 与实际目录、文件职责、依赖关系和执行链路的一致性，追踪上下文和卸载行为。保留原有手动操作和各控制器查询语义。

## 分工与审阅状态

按[仓库入口](../../AGENTS.md)、[统一分工](../../../ai-rules/rules/Agent-任务分工.md)、[计划规则](../../../ai-rules/rules/Doc-_how-to-write-plan.md)和[第一性原理](../../../ai-rules/rules/Code-第一性原理.md)，作者从现有调用反查必要职责，独立检查者复核目标与反例。本次复核已按用户更正移除独立建树、DOM 寻址、多根选择与完整路径竞争。首轮把浏览器可执行的动作当作组件能力，验收失真。重新实施以组件明确提供的行为为准。ID 前缀、跨层省略和同层歧义按上文提案验证，若会改变目标归属，先停下相关实施并回到本篇裁决。当前仅修订方案，等待用户完成回退。

## 审计

- 能力归属｜逐项追溯 Controller 注册和组件行为，比较原 Example 与实测入口｜通用 DOM 嫁接、坐标模拟、为可寻址更换宿主或把缺口改列为展示项

- 需求覆盖｜对照 Dashboard 全部交互，追踪每条命令从公开入口到页面反馈｜只验证方法存在、遗漏可交互示例或把直接操作 ref 当成命令
- 改动授权｜按审阅及实施阶段核对文件差异｜审阅期修改运行时或实施时夹带远程服务与新组件
- 寻址正确性｜从公开入口追踪定义名、别名、ID、层级与当前 Controller｜另建命令树、依赖 DOM、调用远端同名成员、误用旧实例或重复调用
- 根职责｜不调用命令直接挂载第二个根，检查报错来源与清理｜交给 Command 选根、吞掉重复根或误清理首根
- 任务契约｜核对导出入口和同一次调用的执行对象、实参与拒绝路径｜外包 async 丢失 TaskResult、把参数数组当单一参数或吞掉寻址异常
