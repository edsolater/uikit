# State 默认惰性设计

## compute 与 sideEffect 的执行边界

函数 compute 在构造阶段执行一次并收集固定依赖，后续沿用这次完成值。直接 State／State 数组作为 compute 时是持续输入，声明时不消费，实际读取才取得最新完成值。两者依赖变化都只安排 sideEffect。

sideEffect 函数在首次读取时执行。有 compute 时不追踪 sideEffect 的额外读取；无 compute 时才收集自身依赖。
已经读取过的 State 收到任一有效依赖的变化时，只登记下一次 sideEffect；
下次读取才执行，重复读取没有新待办时复用结果。
sideEffect 接收显式输入的完成值，当前值保存上一次 sideEffect 的结果，两者职责独立。
有 compute 时只跟随显式输入依赖；没有 compute 时，sideEffect 的动态分支依赖随实际执行更新。compute: undefined 仍算有 compute，返回 State 的结果跟随独立保留。

普通 sideEffect 值（包括 undefined）在构造时同步覆盖构造结果。
四个 option 的类型、优先级、具体时序和实现差异由
[State SPEC](../createState/SPEC.md#compute-与-sideeffect) 统一定义。

State 的惰性针对 sideEffect 与函数更新：登记待办和依赖失效不执行这些函数，实际读取才推进。函数 compute 按前述规则在构造时执行一次。同步消费者取得 current，异步消费者等待自己这次读取的完整结果。本文描述已确认的目标合同；compute 与 sideEffect 的时序已接通，剩余映射差异由 [State SPEC](../createState/SPEC.md#依赖通知职责) 列出。

## 当前值与待办各自负责什么

当前实现分别承载完成值、等待与后续更新：current 表示已完成值，并与原生读端共同交付，不设未完成的 undefined 占位，pending 表达正在等待的前项，queue 是保存后续函数的 signal accessor。current 交付当下值，pending 阻止后继越过异步前项，queue 让读取者跟踪待办变化。read 读取 queue，因而参与响应式；它接管调用时的待办范围，依序执行可完成步骤，遇等待保留进度。

```mermaid
flowchart LR
    subgraph State[State 节点]
      C[原生 async value 当前值]
      P[pending 等待前项]
      Q[queue 函数待办信号]
      R[read 本次读取]
      Q -->|响应式读取与接管| R
      P -->|等待后续接| R
      R -->|成功步骤| C
    end
    C --> V[val 同步消费者]
    R --> S[slice 固定请求的 Promise]
```

普通值初始化或普通值 set 直接写 current；普通 set 清除旧 pending 和 queue。Promise set 覆盖 pending，清除旧 queue，保留 current。函数 set 追加 untracked updater，不执行、不清前项。sideEffect 函数由 tracked 来源承载，实际读取时才运行，不要求与 updater 共享物理容器；Promise 初始化也是按需接入的初始异步来源，不能推断创建时已运行或已发布值。

相对 updater 取得前一步真正完成的结果。函数返回 Promise 时该步骤进入等待，之后的函数只能等它完成。需要表达“先 +1、再等待 Promise、再 +1”时，用 `set(() => promise)`；直接 `set(promise)` 是覆盖，不保留前面的待办。

业务 set updater 应是纯函数，这是调用方与 State 的君子协定，不增加纯净性检测。每次登记的 updater 只执行0次或1次：未被读取接管就被覆盖可丢弃为0次；执行后的返回值、Promise 或原始业务错误由该项共享，不因等待恢复或多个 slice 重跑。相同函数 set 两次是两项，可各执行一次。tracked sideEffect 计算另循原生语义：首次读取才执行，依赖失效无人读不算；遇原生 NotReady 挂起后，依赖就绪允许原生重新求值。不能把业务 updater 包进这种自动计算而借机重跑，也不以改任务编号伪装业务 body 重试。测试计数观察这些行为，不检测纯净性。

## 为什么读取要有自己的范围

pending 恢复延续的是已经发生的读取。其后新追加、尚未被新 read 接管的函数没有消费者，不能因为旧等待结束就自动执行。

```ts
const request = Promise.withResolvers<number>()
const node = createState(1)
let laterCalls = 0
node.set(n => n + 1)
node.set(() => request.promise)
node.set(n => n + 1)
val(node) // 2，推进到 pending
const first = slice(node)
node.set(n => { laterCalls++; return n + 100 })
request.resolve(10)
await first // 11
laterCalls // 0，追加后无人读取
val(node) // 111，这次读取才执行新函数
laterCalls // 1
```

若追加 +100 后、resolve 前已有第二次 `slice(node)`，第二次读取就接管了新增函数。两个请求共享前项，分别交付 11 和 111；成功前缀和 +100 均只执行一次。第一次切片的范围不会随第二次读取扩大。用户所说的编号表达读取归属和截止，不强制任何内部计数器或字段。

## 派生切片继续所选 Promise 链

同步前缀不等于切片已经完成。切片固定的是调用时连通的未完成 Promise 请求引用及其后续计算，等待未来结果；不能把上游当下数字冻结成完整结果。

```ts
const request = Promise.withResolvers<number>()
const a = createState(1)
const b = state(() => val(a) * 2)
val(b) // 2

a.set(request.promise)
const first = slice(b) // 接管连通的本次请求，不能提前以旧值2完成
request.resolve(10)
await first // 20
```

等待期间 a、b 的同步读取保留已经形成的完成前缀；first 沿所选 Promise 链等到10并得到20。后续新请求不混入本次切片，成功业务更新项与结果仍共享。

## 覆盖不取消已经交出的请求

普通值和 Promise set 是对当前节点的绝对覆盖，旧请求退出当前槽位；已返回的 Promise 仍完成自己的结果，不能回写新节点。

```ts
const request = Promise.withResolvers<number>()
const node = createState(request.promise)
const first = slice(node)
node.set(7)
request.resolve(3)
await first // 3
val(node) // 7
```

绝对覆盖只撤销旧 pending、queue 对当前节点的资格；已经被旧 slice 接管的范围仍完整完成，包括尚未执行的尾部函数。例如旧请求接管 Promise10 后的 +1，再 set(7)，旧 slice 仍应得到11，当前节点仍为7。不能把“覆盖可丢弃0次”扩展为取消已交出请求的尾项。

成功函数、成功回调和结果对象由各次读取共享，不能为切片重新执行。标准 Promise 结算后保持结果；新 slice 取得新读取范围，不要求不同 slice 返回同一 Promise 实例。

## 原生追踪只在实际执行发生

无 compute 时，sideEffect 函数的内部读取在首次实际执行时追踪；有 compute 时只追踪 compute，依赖变化只登记重算，无人读取不运行函数。分支依赖以实际访问为准，不预读未执行分支。普通 set updater 在 untracked 范围执行，其内部读取不会建立持续依赖。转换直接写在普通计算函数中，其中实际读取参与追踪；返回的 State 继续跟随。

依赖追踪直接遵守原生 untrack／runWithOwner 的作用域；实际输入登记只接收同一原生观察范围内的直接读取，也不为某个字段加特殊判断。

queue signal 同时承接待办失效与有效异步完成的响应式发布。已有 `a=createState(1)`、`b=createState(() => val(a)*2)` 首读 b 为2，a.set(n=>n+1) 只排队仍须使 b 失效，下次读 b 才消费得4。有效 pending 完成后交由原生 async value 更新并发布，即使 queue 已空或留有尚未被新读取接管的函数；通知不能直接执行这些晚到函数。旧已覆盖请求不更新 current，也不作为当前有效值通知。这不规定克隆数组、版本字段或额外触发器。

Core 的本地写入通知、内部待办变化通知和 Solid 进展通知各有服务对象。执行器只接收 Core 的同步完成读端与待办通知，不把当前值读取或 Promise 切片混作内部接线；详见 [State SPEC](../createState/SPEC.md#接手阅读的入口)。

State.subscribe 是 State 的核心通知能力：set 成立时同步推送尚未坍缩的读取函数，让订阅方决定是否读取。接到回调不等于 read；只保存 getter 而不调用它，不运行 sideEffect 函数或 updater。通知载荷是 State 的读取入口，例如 `() => val(input)`；多个订阅方调用它时共同经过队列消费，共享同一更新项的一次执行与结果。不能将原始 initializer 或 updater 交给各订阅者分别执行。getter 只在实际调用时 read 并接管当时范围，不是通知时的 slice，不要求每次通知的 getter 具有相同身份。更新函数仍只归 queue 拥有，不能作为订阅载荷让通知设施代为执行。显式订阅通知、Solid UI 的 queue signal 与原生依赖收集是三个职责：前者交出读取能力，queue signal 使 UI 读取者失效，原生机制负责实际 read 的依赖收集与清理。它们不因名字相近而合成另一套依赖图。本轮目标是在 State 核心直接持有纯订阅对象并实现该合同，优先复用 FNKit EventEmitter 与 Subscription，不保存第二份业务值；纯订阅接入已实现，FNKit 无需为本次接入修改。

FNKit createSubscribable 会 result 求值普通函数并同化 thenable，不能直接将 getter 或 State 当作其 setter 载荷；要保留 getter 作为数据和 queue 的执行权，不能盲目合并。Solid RC15 createReaction 支持追踪与一次失效通知、需要重新追踪，但不保证 tracking 回调在变化时不重跑；直接用 createEffect 自动运行初始计算也不满足惰性。具体契约差异见唯一 Plan，本轮优先复用 FNKit 的 EventEmitter 与 Subscription 管理订阅，可在核对实际契约后修改 FNKit。

## dirty 后本地覆盖的 raw 来源边界

raw Solid 闭包建立追踪后失效，无人读取就不再执行来源。若此时又有 State 本地绝对覆盖，在来源尚未实际重读、原生追踪尚未重建前，raw 再变可能无法撤销该本地值。这是保留惰性时已接受的窄互操作限制；实际重读与重建时机以最终源码测量为准，不能把读取本地 current 等同于执行来源。

普通 raw 失效仍只登记 dirty、下次实际来源消费重算，动态分支与 State 直接订阅也仍是核心能力。不给上述组合建立历史图或提前跑来源；消费者调查与原生实证在唯一 Plan 中，边界用例已作为 TODO 记录，未解决且不计通过，普通核心功能的通过不消除该限制。

## 同步 current 与完整请求

val 和 accessor 读取交付当前完成值；已有完成值时同步交付 current，首次 pending 无值时抛原生 NotReady，由 Loading 接管。完成 undefined、null、false、0 和空字符串都保留。slice 等待本次范围完整完成，已有 current 不代表请求已经完成。真实业务错误须传播并使切片拒绝，已有完成值或首次等待都不能成为吞错理由。

这里仅改变 State 的同步 current 读取合同，裸 Promise 的 val 协议不由此改写。then 委托内部 `_slice()`，await 与 Promise.resolve 的读取时机是 JavaScript 真正调用 then 时。普通对象与数组不深度展开，通过 `{ node }` 保留节点身份。

## 同一 State 的两种读取交付

State 自身是原生 async 的 thenable，完整切片由 State 内部 `_slice()` 唯一负责。外部 `slice(s)` 与 `val(s)` 同处 `src/foundation/createState/read.ts`：slice 只委托 `s._slice()`，对应 val 委托 `s._read()` 的入口关系；then 是 State 自身的方法，也委托同一 `_slice()`，不复制接管范围、推进、等待或结算机制。`_slice()` 固定调用时的读取范围并返回标准 Promise，保持现有切片语义。一般 Source 的外部 slice 支持留待后续，本轮只覆盖 State。旧 `async/slice.ts` 与生产 `async/index.ts` 已退出，不保留独立工具实现或兼容再导出；Promise 输入桥接现位于根目录 `promise-like.ts`。read.ts 的 slice、State._slice 与 then 已完成装配。compute 依赖收集与 sideEffect 首次读取执行已接通；最新验收和既有映射差异见 [State SPEC](../createState/SPEC.md#依赖通知职责)。

State 的异步与 thenable 是自身能力，根目录 promise-like.ts 保留 Promise 输入桥接，旧 async 的生产 slice/index 入口已退出。旧外部切片推进职责已收回 `_slice()`，外层仅保留委托，不代表给同步 State 外挂一套 Promise 协议。

## 为什么交给原生 async value

current 不是普通值加错误捕获的备用缓存。原生 async 读取端负责区分未完成、完成 undefined 与真实错误，把首次等待交给 Loading，并在依赖就绪后恢复等待中的 tracked sideEffect。已经存在的 Promise 沿原生设施观察与调度，不人为延后到首读才监听，也不新增异步包装制造不同时间语义。

State 仍负责业务 updater 的一次执行、读取接管范围与绝对覆盖资格；原生恢复不允许重跑业务 updater。初始 tracked 计算被 NotReady 中断后可按原生规则重新求值，成功缓存重复读取仍复用。正式阅读结构已交接，已知两项失败保留，性能已停，本轮已授权实际重组与必要 FNKit 修改，业务调用方不补偿。

## 从正式主线阅读实现

从 [State 实例](../createState/core.ts) 的写入和读取入口看起。写入登记待办，读取固定本次范围。[TodoStepsManager](../createState/state-steps.ts) 按序推进已选步骤，autoTrackRunner 管理实际 State 依赖的订阅，原生追踪由 Solid 接入，两者随所属作用域清理。

Core 的未读步骤与通知 Signal 共用数组。autoTrackRunner 在实际读取后订阅直属 State 的内部失效通知；变化只登记工作，原生观察负责 signal 与等待恢复。详细职责见 [State SPEC](../createState/SPEC.md#接手阅读的入口)。

State 记住已接管的来源更新，以便下次读取沿用同一范围。范围内的每个步骤共享执行结果。旧切片仍可等待自己的结果，只有当前范围能回写 State 的完成值。详见 [State 契约](../createState/SPEC.md#接手阅读的入口)。

最新验证基线、已知边界和新增契约的实现差异见 [State SPEC](../createState/SPEC.md#依赖通知职责)。

## 原生等待与完成 undefined

首次 pending 由原生 NotReady 表达；只有真正完成 undefined，val 才正常返回 undefined，fallback 才可选中。派生计算读取未就绪来源时传播等待，不把 undefined 代入算术。State<T> 的 T 表达完成值，不为 pending 强制加入 undefined。原生 async value 负责 Promise、NotReady 与错误，State 负责更新项一次求值、固定读取范围及覆盖资格。完整验收以唯一 Plan 为准。
