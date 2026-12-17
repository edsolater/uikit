# State 兼容 Promise 协议

2026-11-21 建档，2026-11-22 按用户的三槽位与读取范围纠正合同。**当前结构已交接，2项失败仍保留，性能已停**。本记录不承载第二套实现方案；[State 等待完成值并兼容 Promise 协议](../plans/261122_State等待完成值并兼容Promise协议.md)是唯一现役 Plan。

## 已确定的业务合同

State 分别承担完成值、等待范围和未读更新责任；current、pending、queue 是当前载体名称，不作为物理容器数量要求。current 表示已完成值，并与原生读端共同交付，不设未完成的 undefined 占位，queue 是 signal accessor，read 读取 queue 参与响应式。普通值直接覆盖 current 并清旧 pending、queue；Promise set 保留 current、覆盖 pending、清 queue；函数 set 只追加 untracked 项。初始函数作为原生 tracked 来源登记，实际读取才执行并由原生追踪，依赖变化只入队无人读不算。初始 Promise 是按需接入的初始异步来源，不等同于创建时立即发布。

```mermaid
flowchart LR
    I[业务输入] --> N[State 三槽位]
    N --> R[read 接管当时范围]
    R --> V[val 同步 current]
    R --> S[slice 完整请求 Promise]
    P[pending 恢复] -->|只继续已接管范围| R
```

每次读取接管当时完整待办范围；pending 恢复不能顺带执行后加且无人读取的函数。第二次 read 可以接管后来函数，等待共享前项后继续自己的范围；旧切片结果不扩大。编号表达归属，不要求编号字段。val 经原生 async value 读取，已有值时保留 current，首次 pending 无值抛原生 NotReady，由 Loading 接管；真正完成 undefined 正常返回。裸 val(Promise) 的原协议不因而改变，真实错误不能吞掉。

完整业务例子是 1 → +1 → 函数返回 Promise10 → +1，第一次 val 为2、first slice 等11。其后追加 +100 而没有新 read，Promise 完成后 first11、+100调用0，下次 val 才111；若完成前已有第二次 slice，则旧11、新111。成功前缀、成功回调和结果对象共享，不重复计算。直接 set(Promise) 是覆盖，不能表达例中等待前的前缀。

普通值或 Promise 覆盖使旧请求对当前节点失效，但不取消已经返回的 Promise。先 slice 待完成3、再 set(7)，旧 slice 仍3、当前仍7，旧请求不能回写。有效 pending 完成后交由原生 async value 更新并发布，通知本身不能执行未被读取接管的晚到函数；被覆盖旧结果不作为当前有效值通知。

State<T> 的 then 委托内部 `_slice()`；slice 始终返回标准 Promise 等本次完整范围，不以旧 current 提前结算。await、Promise.resolve 保持 JavaScript 真正调用 then 的时机。普通对象与数组不深度展开，`{ source: node }` 保留身份。短期等待方退出不取消已交出的 Promise。

## State 自身的切片能力

State 自身是原生 async 的 thenable，完整切片由 State 内部 `_slice()` 唯一负责。外部 `slice(s)` 与 `val(s)` 同处 `src/foundation/createState/read.ts`：slice 只委托 `s._slice()`，对应 val 委托 `s._read()` 的入口关系；then 是 State 自身的方法，也委托同一 `_slice()`，不复制接管范围、推进、等待或结算机制。`_slice()` 固定调用时的读取范围并返回标准 Promise，保持现有切片语义。一般 Source 的外部 slice 支持留待后续，本轮只覆盖 State。旧 `async/slice.ts` 与生产 `async/index.ts` 已退出，不保留独立工具实现或兼容再导出；Promise 输入桥接现位于根目录 `promise-like.ts`。read.ts 的 slice、State._slice 与 State 方法 then 已完成装配；入口已接通；正式阅读结构已落盘，可从 Core 主线接手阅读；当前仍有2项真实失败和1项 raw 窄边界 TODO，性能方向已停止。

异步与 thenable 不是 State 外挂的 Promise 协议；旧外部入口的范围与等待责任由内部 `_slice()` 接管，外层不保留平行机制。Promise 输入桥接已移至根目录 promise-like.ts，旧 async 的生产 slice/index 入口已清理。

## 更新项与订阅合同

业务 set updater 应是纯函数，这是调用方与 State 的君子协定，不增加纯净性检测。每次登记的 updater 只执行0次或1次：未被读取接管就被覆盖可丢弃为0次；执行后的返回值、Promise 或原始业务错误由该项共享，不因等待恢复或多个 slice 重跑。相同函数 set 两次是两项，可各执行一次。tracked 初始 Source 计算另循原生语义：首次读取才执行，依赖失效无人读不算；遇原生 NotReady 挂起后，依赖就绪允许原生重新求值。不能把业务 updater 包进这种自动计算而借机重跑，也不以改任务编号伪装业务 body 重试。测试计数观察这些行为，不检测纯净性。

State.subscribe 是 State 的核心通知能力：set 成立时同步推送尚未坍缩的读取函数，让订阅方决定是否读取。接到回调不等于 read；只保存 getter 而不调用它，不运行初始函数或 updater。通知载荷是 State 的读取入口，例如 `() => val(source)`；多个订阅方调用它时共同经过队列消费，共享同一更新项的一次执行与结果。不能将原始 initializer 或 updater 交给各订阅者分别执行。getter 只在实际调用时 read 并接管当时范围，不是通知时的 slice，不要求每次通知的 getter 具有相同身份。更新函数仍只归 queue 拥有，不能作为订阅载荷让通知设施代为执行。显式订阅通知、Solid UI 的 queue signal 与原生依赖收集是三个职责：前者交出读取能力，queue signal 使 UI 读取者失效，原生机制负责实际 read 的依赖收集与清理。它们不因名字相近而合成另一套依赖图。本轮目标是在 State 核心直接持有纯订阅对象并实现该合同，优先复用 FNKit EventEmitter 与 Subscription，不保存第二份业务值；纯订阅接入已实现，FNKit 无需为本次接入修改。

绝对覆盖只撤销旧 pending、queue 对当前节点的资格；已经被旧 slice 接管的范围仍完整完成，包括尚未执行的尾部函数。例如旧请求接管 Promise10 后的 +1，再 set(7)，旧 slice 仍应得到11，当前节点仍为7。不能把“覆盖可丢弃0次”扩展为取消已交出请求的尾项。

FNKit createSubscribable 经 result 求值普通函数并同化 thenable，直接把 getter 或 State 作为 setter 载荷不满足惰性。immediately 默认 true、可 false，相同值默认不推送、可 force:true，这些选项不自动构成 State 的通知合同。原生 createReaction 的一次通知需重新追踪，不保证 tracking 回调不重跑；createEffect 自动运行初始计算不满足无人读不算。具体复用差异见唯一 Plan，本轮优先复用 EventEmitter 与 Subscription，不增加另一份业务值。

## 原生默认边界与实施授权

首次 pending 由原生 NotReady 交给 Loading，不用 undefined 占位，也不提前选 fallback。真正完成 undefined 正常返回。State<T> 的 T 表达完成值，不为 pending 强加可选类型，不新增第二 read API 或 StateView。派生计算的原生挂起与就绪恢复不等于业务 updater 可以重试。

已经存在的 Promise 由原生 async 机制观察，读前完成的可见性遵循其默认调度，不另造首次 read 前禁止观察的要求。此前的未读 Promise 二择一问题退出。read.ts、State._slice 与 then 已接通，生产重组已落盘；原型的局部证据不代替完整行为与全量验证，不修改 index、dist，不 build 或提交；FNKit 可按实际需要修改，纯订阅复用不以该库不可变为前提。

## 当前交接与证据

Core／Origin／Range／node 结构已落盘，State.unobserved／loadingValue 已撤销，原生插件配置未改。最新整体771通过、2失败、1TODO，浏览器455通过，类型与差异退出0；性能方向已停止。此前776／455只属于上一结构阶段，不作本版全绿依据。

两失败为异步自动动作重复同值 `[2,4,4]` 与 History.prev 重复推进到当前5而非上一值2；mapper未重跑，失败断言保留。它们是实际限制，未解决；raw窄边界为独立TODO。用户选择先交清楚可阅读结构，不为凑全绿增加协调机制。职责、接口与证据见[实施详情](../../agents/运行方案/261122_State等待完成值并兼容Promise协议_实施详情.md)。

旧版本曾通过 760 项单测、453 项浏览器测试、类型与差异检查，以及同套9项原生对比性能检查。旧采样194.13秒，热 val 与两层整链曾较更早阶段中位值慢约14.6%和18.6%；这些只是旧语义证据。

[旧整体单测](../../agents/run/state-request-inputs/final-facade-unit.log) · [旧浏览器测试](../../agents/run/state-request-inputs/final-facade-browser.log) · [旧类型检查](../../agents/run/state-request-inputs/final-facade-type-check.log) · [旧性能结果](../../agents/run/state-performance/2026-11-22T04-20-26-986Z/results.json)

[State SPEC](../../src/foundation/createState/SPEC.md) · [惰性设计](../../src/foundation/docs/State默认惰性设计.md) · [API 契约与示例](../../src/foundation/docs/State%20API契约与示例.md)
