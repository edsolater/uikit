# State 兼容 Promise 协议

2026-11-21 记录。2026-11-22 每份工作继续自身来源，Core 与 State API 已完成分责，全量行为检查、独立审查与同套 9 项性能检查均通过；性能变化详见下方结果。

## 当前已经成立的来源与完成值

State 的内容类型表达完成值。Promise 作为输入来源时，由读取链等待它完成，再交付完成值；mapper 返回 Promise 时同样如此。

```ts
const request = Promise.resolve(3)

const number = state(request) // State<number>
const doubled = state(number, n => Promise.resolve(n * 2)) // State<number>
const record = state({ promise: request }) // State<{ promise: Promise<number> }>
```

前两项在等待结束后分别交付数字 3 与 6。第三项交付包含原 Promise 引用的普通对象，读取 record 不等待它的 promise 字段。

来源展开沿当前值的外层 State 与 Promise 包装继续读取，普通对象和数组本身就是业务值，读取链不会遍历它们的属性。业务确实需要持有 Promise 对象时，可以像第三项那样通过对象字段表达。

```mermaid
flowchart LR
    P[Promise 来源] -->|等待完成| S[State 的完成值]
    M[mapper 返回的 Promise] -->|等待完成| S
    O[含 Promise 字段的普通对象] -->|保留对象与字段引用| V[State 的对象值]
```

当前 API 与测试已包含 Promise 输入、异步 mapper 和完成类型的验证。本轮进一步为 State 节点自身接入 Promise 协议，输入来源与节点等待仍是两个不同方向。类型层面写出的 `State<Promise<T>>` 也不能作为 UI 节点应该交付 Promise 的依据。`createState<Promise<T>>(input)` 中的泛型描述输入来源，API 对其输出仍推导为 `State<T>`。

[State 输入与完成值实现](../../src/foundation/createState/tools/state.ts) · [读取与完成类型](../../src/foundation/createState/read.ts) · [异步 mapper 行为](../../src/foundation/createState/tools/state-map.test.ts)

## 本轮确定的切片与节点等待协议

State<T> 接入 PromiseLike<T>，then 只委托 slice。slice 在直接调用时固定当前值连同已经提交的整份剩余工作，并统一返回标准 Promise<T>，等待全部工作完成后交付最终结果。来源为直接值、Promise 或返回它们的函数，接口形态保持一致；读取和计算失败通过拒绝交付。实施职责见[现役 Plan](../plans/261122_State等待完成值并兼容Promise协议.md)。

```ts
const request = Promise.withResolvers<number>()
const node = createState(request.promise)
const selected = slice(node)
node.set(7)
flush()
request.resolve(3)

await selected // 3
val(node) // 7
```

切片只固定入口工作，各项来源任务和显式映射首次消费时选定要推进的工作，函数来源只记录自己的实际输入，等待恢复继续原工作。同一请求就绪只完成原工作，初始 NotReady 后首次成功也不会发布替代工作；只有来源身份变化才登记新的来源工作。尚未执行的分支不预读、不推断；实现不保存全局版本历史或建立另一套依赖图。成功步骤的队列结果由切片和普通读取共享，来源未更新时，slice 后 val 取得同一对象，成功计算不重复执行。

State 独立保存已经完成的 value，待办只保存剩余工作。读取推进到首个必须等待的异步阻挡就停；成功前缀已经更新当前值，但 Promise 未完成及其后继步骤尚未产生新值。例如 1 → +1 → 待完成 Promise10 → +1，val 可读 2，slice 必须 pending 到完整结果 11，成功前缀只计算一次。任务持有的 State 来源内部严格等待其完整工作，用户函数显式 val 保持当下值语义。

val 保持同步，有值时交付当下完成值，首次尚无完成值时沿原生边界传播 NotReady。slice 无论值是否已就绪都返回 Promise。node.then 在实际调用栈内切片；await node 和 Promise.resolve(node) 按 JavaScript 的 thenable 调度调用 then，不能把 Promise.resolve 的调用行等同于 then 已经运行。

标准 Promise 结算后结果固定。需要传递节点身份时，使用 `{ source: node }`，消费端通过 state(promise, record => record.source) 继续跟随该节点。普通对象和数组的 Promise 属性保留原引用，来源读取不深度遍历属性。

切片等待独立于短命调用方 owner，调用方退出不会取消已经开始的标准 Promise。State 来源自身的作用域保持原有规则，失败保持原始原因。Promise 输入读取与切片同属 createState/async，原生 resolve 接管等待和结算。既有 PromiseLike 输入识别沿用原契约。

## 本轮行为验收

- slice 的值、Promise 和函数来源统一返回 Promise<T>；同一 Promise 等完整捕获工作结束，不能以已有值提前完成；同步读取或计算错误成为拒绝。
- 切片等待原来源时，后续 set 只改变当前节点，旧 request 完成为 3 时切片为 3、当前值仍为 7。
- 实际访问的来源工作在等待恢复后继续推进，分支不提前读取。
- 成功步骤只执行一次，slice 与随后 val 取得同一完成对象。
- then 采用 slice 规则，await 和 Promise.resolve 保持 JavaScript 的实际 then 调用时序。
- 拒绝原因、等待方退出、来源生命周期、普通对象字段引用均符合既有约定。
- 本轮 UIKit 整体单测、浏览器测试、类型检查与差异检查均已通过，具体证据见下方验证状态。

[State SPEC](../../src/foundation/createState/SPEC.md) · [State API 契约与示例](../../src/foundation/doc/State%20API契约与示例.md) · [切片单测](../../src/foundation/createState/async/slice.test.ts) · [真实浏览器等待](../../src/foundation/createState/async/slice.browser.test.tsx)

## 上一阶段检查记录

该阶段整体单测 87 个文件、756 项通过，浏览器测试 71 个文件、453 项通过，`tsc --noEmit` 和 `git diff --check` 均退出为 0。四个生产文件的冻结注释多重集与 158 个测试文件的 SHA 校验一致。这些是当时版本通过已有检查的记录，不证明最新复审发现的行为缺口已经修复，也不代替用户验收。

[本轮整体单测日志](../../agents/run/state-value-review/final-all-unit.log) · [本轮浏览器测试日志](../../agents/run/state-value-review/final-all-browser.log) · [本轮类型检查日志](../../agents/run/state-value-review/final-type-check.log)

以下 729 项结果仅为此前固定来源版本的历史证据。

## 固定来源前版验证记录（非本轮完成依据）

此前固定来源切片整体单测 86 个文件、729 项和浏览器测试 71 个文件、452 项通过，类型与差异检查通过。该记录不覆盖本轮成功前缀与完整工作切片的修正。

[固定来源前版整体单测日志](../../agents/run/state-slice-review/all-unit.log) · [固定来源前版浏览器测试日志](../../agents/run/state-slice-review/all-browser.log) · [固定来源前版类型检查日志](../../agents/run/state-slice-review/type-check.log)

## 前版验证记录

前版按等待期间跟随来源更新的规则，曾通过整体单测 86 个文件、720 项和浏览器测试 71 个文件、452 项，以及类型与差异检查。该结果只作为前版行为的历史记录，当前完整工作切片须以本轮重新验证及其日志为准。

[前版整体单测日志](../../agents/run/state-await-review/all-unit.log) · [前版浏览器测试日志](../../agents/run/state-promise-browser-final.log)

## 来源原生读取阶段验证记录

此前实测的原生 signal 来源无读重算缺口，已按同一 Plan 补齐行为测试、冻结并完成来源调度修正。来源首次实际消费后，上游更新只登记新待办，下次消费才计算。独立完成值、剩余工作、val 的当下值、slice 的固定整份请求，以及成功步骤去重和来源生命周期均保留。

本轮直接读取原生来源 accessor，等待与错误沿 Solid 机制交接，也修复了组件构建期未跟踪读取挂起后不能恢复的四项 Loading fixture。退出独立来源调度桥、重复捕获和手工错误交接，业务组件和冻结测试保持原状。

整体单测 87 个文件、760 项与浏览器测试 71 个文件、453 项通过，类型和差异检查退出为 0，五份源码注释与 158 个行为测试冻结校验通过，索引保持原状。独立源码审查已通过，正式性能对比 9 项全部通过，总耗时 186.87 秒。通过表示基准行为与采样断言成立，不表示与原生 SolidJS 2.0 速度相同。性能 JSON 的最终独立复核已通过；已有工程证据不替代用户验收。

[唯一现役 Plan](../plans/261122_State等待完成值并兼容Promise协议.md) · [本轮整体单测](../../agents/run/state-core-rebuild/final-all-unit.log) · [本轮浏览器测试](../../agents/run/state-core-rebuild/final-all-browser.log) · [本轮类型检查](../../agents/run/state-core-rebuild/final-type-check.log)

[正式性能日志](../../agents/run/state-lazy-source-benchmark/permanent-final.log) · [原生 Solid 对比结果](../../agents/run/state-performance/2026-11-22T03-43-31-687Z/results.json)

## 每份工作继续自身来源的结构整理

最新实现中，切片只固定入口工作；State 来源任务和显式映射首次消费时选定自身要推进的工作。来源计算统一交接生命周期与自己的实际输入，不再维护、合并和释放切片全图输入表。

严格推进归 Core，公开读取、前缀、equals 与 loadingValue 交付归 State API；节点直接使用已有工作入口，不增加读包装或复制结果。原始返回源与当前结果源各自维护生命周期，同实体结果继续复用观察。本轮整体单测 760 项、浏览器 453 项及类型与差异检查通过，五份源码注释和 158 个冻结测试校验通过。最终独立审查与同套 9 项性能检查已通过，采样总耗时 194.13 秒。Core 446 行与 State API 236 行已按严格工作和公开交付分责；本轮没有广泛提速，热 val 与两层整链较前阶段中位值分别约慢 14.6% 和 18.6%，原始样本与退步如实保留。

[唯一现役 Plan](../plans/261122_State等待完成值并兼容Promise协议.md) · [本轮整体单测](../../agents/run/state-request-inputs/final-facade-unit.log) · [本轮浏览器](../../agents/run/state-request-inputs/final-facade-browser.log) · [本轮类型检查](../../agents/run/state-request-inputs/final-facade-type-check.log) · [最终性能结果](../../agents/run/state-performance/2026-11-22T04-20-26-986Z/results.json) · [最终性能日志](../../agents/run/state-lazy-source-benchmark/permanent-owner-final.log)
