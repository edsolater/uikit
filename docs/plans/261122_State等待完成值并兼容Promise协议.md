# State 完成值与待办分离并提供切片读取

目的为保持 State 按需计算、成功步骤只计算一次，并让两种读取意图各自成立：val 同步取得当下已经成功形成的值；slice 静态截取调用时已经提交的整份工作，等待它全部完成后交付结果。本 Plan 负责下方[全局信息流](#全局信息流与职责)中从 State 接收更新到这两种读取结果的连续区段。范围为 UIKit 的 State 底层、相关测试和文档，跨仓库消费者另行处理。

## 目的与选定的结构方向

目的保持未消费时不计算、依赖更新可靠登记、成功计算不重复、完成值读取一致。用户选定的结构方向是 State 独立保存已经成功形成的 value，队列只保存尚未完成的待办。处理成功后待办移除，全完成时为空；空待办直接呈现 value。清到零或清到一属于实现产生的表现，不能反过来成为公共行为目的或测试预期。结构审查检查存值与待办职责是否分开，避免队列继续兼任最终值缓存。

完成值可以是 undefined、null、false、0 或空字符串，必须与“从未形成完成值”区分。Promise 尚未完成时不能作为新完成值覆盖 value；只有实际消费成功取得完成值后才允许发布。错误也不构成新的完成值，继续沿既定错误边界传播。

State 独立保有 completedValue，原生机制负责响应式追踪、等待与错误交接。任务队列只保存未完成工作，具体最少载体由实际行为用例决定。允许同一请求记录关联 value、hasValue 和 queue，例如 `{ value, hasValue, queue }` 可表达该请求的完成事实与待办；这不是再复制一份完成值缓存，也不要求采用此字段形状。本 Plan 区分行为目的与结构方向，不预先规定内部数组项、私有字段或额外缓存结构。行为测试检查公共 API，结构审查核对完成值与待办职责分离及未完成工作退出后的组织方式。

## 读取与更新的语义

```ts
const request = Promise.withResolvers<number>()
const node = createState(1)
val(node) // 1，已经形成完成值

node.set(request.promise)
flush()
val(node) // 1，新来源尚未完成，不覆盖当前值
const selected = slice(node) // 仍在等待本次已经提交的 request

request.resolve(3)
await request.promise
flush()
// 新来源完成后，实际消费才能发布新的完成值。
await selected // 3，本次捕获的工作完成后才交付
val(node) // 3
```

建立节点、传递引用和未消费的更新不执行计算。实际读取按顺序处理仍有效的待办，每一步成功形成完成值时就交付该结果并移除相应待办，不能等整轮全部返回才更新 value。后一步等待保留已经成功的前缀值及剩余工作。相对 updater 必须使用前项真正完成的结果，不能以旧 value 跳过仍在等待的前项。

成功前缀后仍有待办等待时，val 可以取得成功前缀形成的当前值。尚未完成的 Promise 没有产生新值，排在它后面的 updater 也不能先执行。slice 等待的是调用时整份工作完成，两者具有不同的时间语义。

```ts
const request = Promise.withResolvers<number>()
const node = createState(1)
val(node)
let prefixCalls = 0
node.set(n => {
  prefixCalls++
  return n + 1
})
node.set(() => request.promise)
node.set(n => n + 1)

val(node) // 2，成功前缀已经交付，后一步仍在等待
const selected = slice(node) // 仍在等待，不能提前以 2 完成
request.resolve(10)
await request.promise
flush()
await selected // 11，后继 updater 以真正完成的 10 为输入
val(node) // 11
prefixCalls // 1，成功前缀没有重放
```

领域链路按自然进度组织。读取才推进工作，连续处理能够同步完成的步骤，遇到第一个必须等待的异步阻挡就停止，保留已经形成的 value 和正在等待及尚未执行的剩余行为。等待恢复后接续这份进度，不重新生成请求或重放成功前缀。同一工作就绪和初始 NotReady 后首次成功都继续原工作，不能误发新工作触发重复 mapper 或副作用；只有来源身份变化才登记新的来源工作。

```text
读取请求：
  从该请求已有 value 与剩余行为继续
  逐项执行可完成步骤，成功结果写入 value，成功待办退出
  遇到必须等待的步骤就停，留下 value 与剩余行为

val(node)：
  推进当前请求至首个异步阻挡或全部完成
  交付当下 value；尚无任何完成值时交给原生等待

slice(node)：
  捕获调用时 value 连同整份剩余行为
  以整体 Promise 等待捕获工作全部完成
  同一请求继续推进时保留已经返回的 Promise
  后续 set 属于新的当前工作，不进入旧切片
```

队列消费通过 SourceReader 回调取得来源的严格完成结果，以免把上游尚未完成时的当下旧值当成该步骤的最终结果；业务 val 始终表达当前值读取。该回调只交接一次来源读取意图，不建立第二套依赖图。源码注释须写清回调和参数代表“完成该步骤所需的来源结果”，不得将当前值读取与严格来源读取混为一谈。测试和注释先依此准备并重新审查冻结，再修改逻辑。

此前候选把整轮队列消费交给单个原生 Memo，只有整轮返回时才保存结果；该接法无法在后一步等待时交付中间完成值 2。原生机制仍负责响应与异步，具体完成值和待办组织以这条实际用例检验。函数已返回的 Promise 继续作为同一次待完成结果接续，等待恢复不能重放函数来重新生成请求。

val 保持同步，只交付已经成功形成的当前值。如果首次读取时从未形成完成值，pending 仍沿原生边界传播 NotReady。slice 始终返回标准 Promise；同一次返回的 Promise 在捕获工作完成之前保持 pending，读取或计算失败转换为拒绝。已经存在完成值不代表捕获工作已经完成，不能据此提前 resolve。两种读取共享成功步骤的实际结果，不能为切片重新计算成功前缀，也不能给 slice 增加旧值回退。

## 整份工作与切片边界

slice 在调用栈中截取当时已经提交的整份工作，包括尚未完成的更新；这与调用时是否已经存在完成值无关。后续 set 可以改变当前节点，但不混入已经开始的切片；旧工作完成也不能回写覆盖更新后的当前节点。

```ts
const request = Promise.withResolvers<number>()
const node = createState(request.promise)
const selected = slice(node)

node.set(7)
flush()
request.resolve(3)

await selected // 3
val(node) // 7，旧请求完成不能覆盖更新后的当前节点
```

切片固定本次选中的入口工作；各项任务首次访问来源时各自固定要推进的工作，来源计算只记录自己的实际输入，等待恢复继续处理原工作直至完整结果。分支尚未执行时不提前读取或推断其依赖，不建立另一套订阅图或全局历史。待办清空后，已经选中的切片仍应交付自己的最终完成值。同一请求的后续推进不得替换已经返回的整体 Promise；这不等于要求不同 slice 调用具有相同 Promise 身份，也不要求建立全局 Promise 缓存。

State<T> 实现 PromiseLike<T>，T 为完成值。then 只委托 slice，直接调用时采用相同读取时机。await node 与 Promise.resolve(node) 按 JavaScript 的 thenable job 调用 then，切片发生在 then 真正执行时，不增加时序补偿。Promise 已经结算的结果固定，新调用读取新的当前值。

## 全局信息流与职责

```text
Source → state/createState → 待办队列
                              │ 实际消费
                              ├─ 成功步骤 → 独立完成值 value → val / UI
                              │              └─ 成功待办移除，全部完成后队列为空
                              ├─ pending → 保留成功前缀 value 与未完成工作
                              │            └─ 从未形成 value → 原生等待
                              └─ error → 原生错误边界，value 不被错误替换

slice / then → 固定调用时已提交的整份工作 → 处理至完整结果 → Promise 交付
                       └─ 共享已成功步骤，pending 期间不提前交付前缀值
后续 set → 当前节点的新工作，不混入旧切片，也不接受旧结果回写
```

State 核心拥有完成值、待办、来源失效和生命周期。读取、更新和原始来源查询各自使用同一事实，不把存值责任转移到 slice。原生机制负责响应式传播和异步交接，State 自身保存每一步已经形成的完成值，队列负责工作顺序和退出。

createState/async/ 组织 Promise 输入读取、标准 Promise 切片和 then 桥接。原生等待独立于短命调用方，调用方释放不取消已开始的 Promise，State 来源作用域保持原有规则。普通对象和数组的属性不深度展开，显式的 { promise } 或 { source: node } 保留其字段引用。mapper 的 untrack 与默认值顺序继续保持。

## 旧机制退出与边界

旧的“队列唯一保存成功值”“清到一项即最终缓存”“没有独立完成值”的描述属于已经退出的方法，不能作为新实现的兼容要求。队列消费负责待办完成，独立 value 负责对外交付。成功计算产生的对象和结果必须复用，不能为满足切片再建立一条重复计算链。

本轮不新增 subscribe 或另一套通知协议。FNKit 的 Subscribable 只作为未来 TODO 记录，等待单独需求与设计，不纳入当前验收。

## 行为验收

以下均为公共 API 的可观察表现，先写完整行为测试再修改实现。初始化、updater、mapper、effect，以及其他会造成重复计算或副作用的真实调用次数都属于行为验收，不能因调用发生在内部而排除。测试必须记录以检验无读不算、成功步骤不重算和动作不重复；纯 helper 的拆分数量不机械锁定。测试不通过断言私有队列长度来绑定算法；结构方向由独立源码审查核对。

- 已有完成值 1 后写入 pending，val 仍为 1；此时 slice 返回的同一 Promise 保持 pending，直到捕获的请求完成为 3 才交付 3。不得以已经存在 value 判断工作已经完成。
- 初次没有完成值时 val 进入 NotReady，slice 等待本次原请求；后续 set(7) 不替换旧 request 最终为 3 的切片，也不允许旧完成覆盖当前的 7。
- undefined、null、false、0 和空字符串都能成为有效完成值，后续 pending 保留它们，不能以真假或 undefined 判定从未完成。
- 成功 relative 前缀从 1 产生 2，下一步返回 Promise 等待时 val 为 2；slice 必须保持 pending。Promise 完成为 10 后，后继 updater 得到 10，原 slice 最终交付 11，成功前缀实际调用仍为一次。Promise 等待期间它本身与后继 updater 都没有产生新的当下值。
- slice 调用之后的新 set 不进入该切片，旧工作完整结果不能覆盖当前节点的新值；同步值、初次 pending 和已有成功前缀后 pending 都适用这条边界。
- pending 前项之后的相对 updater 不提前运行，前项完成后以它的完成值为 previous；已返回的整体 Promise 接续同一次请求并完成，后续推进不能替换它，成功前缀不会重放。
- 读取在首个必须等待的异步阻挡停下，已经成功的 value 对 val 可见；严格来源读取等待该来源所选工作的完整结果，不把它的中间值当作下游步骤完成。
- 无实际消费时初始化、相对更新和 mapper 的真实调用次数为零；首次成功消费执行一次，重复读取不增加调用次数；依赖的有效变化继续使后继更新，没有新的有效更新时 slice 和 val 共享同一对象引用。
- 同步值、Promise 及返回两者的计算函数统一遵循当前完成值规则，slice 统一返回 Promise，异常以同一原因拒绝。
- mapper 不追踪其中隐式读取，但返回 State 的后续更新继续跟随；依赖注入和分支换源不因新存值结构失效。
- effect 与其他可能重复计算或产生副作用的调用遵循原有消费和去重行为，真实调用次数纳入验证，不因其内部实现身份而忽略。
- 普通对象的 Promise 属性保留引用，then 的 JavaScript 调度与已有 owner 生命周期保持既定契约。
- UIKit 整体单测、浏览器测试、类型检查与差异检查通过；State<T> 始终表达完成值类型 T。

## 实施顺序与停止信号

先重新完成行为测试并独立审查，生产逻辑在此之前保持原状。此前把 slice 写成“有完成值就立即交付旧值”是 Agent 对既定切片意图的误解，相关预期必须纠正。旧测试中通过 `nativeResolve(() => val(node))` 等待完整任务的调用应迁移为 slice，保留最终结果 11、mapper 结果 6、错误拒绝和 history 结果 5 等原有行为目的，不能将它们改成中间值 2 来取得通过。其他旧预期确实与已确认契约冲突时，允许在测试准备阶段修正并说明依据；失败与错误传播的断言必须保留，不能借完成值保留而吞错。

测试准备完成后冻结测试，接着准备并审查所需源码注释，写清新结构的主责和交接，再冻结注释。最小实验提供原生懒计算的行为依据，不替代上述公共行为测试。随后进入正式逻辑实现，按最短链路组织存值与待办消费，期间不得再修改测试或源码注释，也冻结对应文档。实现必须通过已经确定的调用次数、依赖、更新顺序及读取结果断言。

逻辑完成后执行 UIKit 整体检查并独立复核，结构审查核对完成值与待办各自的职责，并审查函数分配、黑盒化注释、职责清晰度与维护链路，删除没有行为依据的冗余。逻辑阶段结束后按实际结构同步 State SPEC、惰性设计说明、API Guide 和协议记录；最终验证后再更新完成状态，退出旧的单项队列缓存方法描述。

若实现让 slice 在整份工作完成之前以已有值提前结算、为 slice 添加旧值回退、提前消费无人读取的计算、以旧 value 绕过 pending 前项、让旧切片回写覆盖新节点，或让完成 undefined 再次表现为未知，先回到 State 结构定位，不通过放宽行为断言取得通过。

依据[Plan 写法](../how-to-write-plan.md)、[任务分工](../../../ai-rules/rules/Agent-任务分工.md)和[第一性原理](../../../ai-rules/rules/Code-第一性原理.md)执行。主 Agent 协调，施工者负责最短实现与测试，独立约束检查者从用户目的审查结构必要性与行为。本 Plan 继续承接[协议记录](../todo/261121_State兼容Promise协议.md)，与[State 默认按需计算 Plan](261120_State默认按需计算.md)交接，旧队列缓存方法以本次明确裁定替代。

## 状态与已有证据

此前固定来源切片版本曾通过整体测试，但它仍把队列当作成功值载体，本轮不沿用其完成判断。最小实验曾验证原生懒计算的既有值保留和等待行为，但“成功前缀 2、下一步 pending”反例说明单个 Memo 的整轮返回不足以交付中间完成值。State 独立存值、原生机制负责响应与异步的方向继续保留，具体最少载体由实际用例决定。

此前 Plan 将 slice 错写为有 value 就立即交付当前值，这是 Agent 的理解与实现方向错误，不是用户改变了切片需求。该描述已经退出，本次修订恢复“固定调用时整份工作并等待其完整结果”的意图。自然推进与严格来源读取的方向已经独立复核通过，测试和源码注释按准备阶段审查冻结后进入逻辑修改。

上一阶段检查记录：State SPEC、API Guide、惰性设计及协议记录已按当时实现结构同步，当前实现使用 StateWork 保存独立完成值和纯剩余待办，SourceReader 区分内部严格来源读取与业务显式 val 当前值读取。整体单测 87 个文件、756 项通过，浏览器测试 71 个文件、453 项通过，`tsc --noEmit` 与 `git diff --check` 均退出为 0。四个生产文件的冻结注释多重集与 158 个测试文件的 SHA 校验一致。历史测试通过记录不替代本轮证据，工程验证也不代替用户验收。

[本轮整体单测日志](../../agents/run/state-value-review/final-all-unit.log) · [本轮浏览器测试日志](../../agents/run/state-value-review/final-all-browser.log) · [本轮类型检查日志](../../agents/run/state-value-review/final-type-check.log)

## 来源原生读取阶段验证记录

最新复审发现的原生 signal 来源缺口已进入同一 Plan 继续实施：来源第一次消费后，上游更新只登记待办，没有再次消费时不重新运行用户函数。State 仍独立保存完成值与剩余待办，原生计算接管实际读取过的依赖、等待和错误；切片只固定自己的已访问工作，保留原定验收。

本轮退出单独的来源调度桥，以及 Core 与桥之间 blocked／queued 的往返和重复捕获。实际消费直接经过原生 accessor，读取不再依靠 JavaScript 手工保存并转抛 NotReady。这同时修复了组件构建期 untrack 读取进入 Loading 后无法恢复的真实失败，业务组件与冻结行为测试不承担补偿。

本轮整体单测 87 个文件、760 项与浏览器测试 71 个文件、453 项通过，包含此前四项失败的真实 Loading fixture。类型检查与差异检查退出为 0，五份源码注释和 158 个冻结测试校验通过，Git index 保持原状；UIKit dist 未构建。独立源码审查已通过，正式性能采样完成：与原生 SolidJS 2.0 对比的 9 项基准全部通过，总耗时 186.87 秒。基准通过表示行为与采样断言成立，不表示 State 与原生速度相同；具体耗时见结果。性能 JSON 的最终独立复核已通过，历史测量不替代本轮证据。

[本轮整体单测](../../agents/run/state-core-rebuild/final-all-unit.log) · [本轮浏览器测试](../../agents/run/state-core-rebuild/final-all-browser.log) · [本轮类型检查](../../agents/run/state-core-rebuild/final-type-check.log)

[正式性能日志](../../agents/run/state-lazy-source-benchmark/permanent-final.log) · [原生 Solid 对比结果](../../agents/run/state-performance/2026-11-22T03-43-31-687Z/results.json)

## 每份工作继续自身来源的结构整理

本轮继续同一按需计算目的，删除两层来源读取上下文，以及切片与计算之间的整表合并、共享登记和释放交接。来源计算统一在一个上下文中推进，未完成时只保存自己的实际输入。切片只固定入口工作，State 来源任务和显式映射首次消费时各自选定所需工作，之后等待继续推进；原生追踪、完成值与剩余待办的责任不变。

严格推进与来源观察归 Core，公开 read、交付 Memo、前缀、equals 与 loadingValue 规则归既有 State API；节点直接消费已有工作入口，不增加读包装或复制完成值。当前结果按来源实体持续观察，移除 started 标记并复用 State API 唯一选项合同。正式整体单测 760 项、浏览器 453 项、类型与差异检查通过，五份注释及 158 个行为测试冻结校验通过，索引和 dist 保持原状。最终独立审查与同套 9 项性能检查已通过，采样总耗时 194.13 秒。当前 Core 446 行负责严格工作与来源，State API 236 行负责公开交付；本轮没有广泛提速，热 val 与两层整链较 03-43-31 阶段中位值分别约慢 14.6% 和 18.6%，保留原始样本，不将退步全部归为噪声。

[本轮整体单测](../../agents/run/state-request-inputs/final-facade-unit.log) · [本轮浏览器](../../agents/run/state-request-inputs/final-facade-browser.log) · [本轮类型检查](../../agents/run/state-request-inputs/final-facade-type-check.log) · [最终性能结果](../../agents/run/state-performance/2026-11-22T04-20-26-986Z/results.json) · [最终性能日志](../../agents/run/state-lazy-source-benchmark/permanent-owner-final.log)
