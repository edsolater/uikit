# State 等待完成值并兼容 Promise 协议

本 Plan 要让业务同时取得同步的当前值和一次读取的完整异步结果：`val(node)` 推进本次读取并经过原生 async value 交付完成值，首次未完成时进入 Loading，`slice(node)` 等待本次读取接管的全部待办。业务计算仅由实际读取启动，读取共享结果且不重复业务更新项；原生 NotReady、Loading、错误和可靠依赖共同构成正确性，逻辑应围绕这些责任保持清楚。

当前为**正式阅读结构已落盘交接，2项真实失败保留，性能方向停止**。用户已恢复边解释边修改的授权；保留已证明的原生接线算法，重新闭合数据所有权与最小单向接口，先完成测试准备审查，再按新结构施工。不修改 Git index 或 dist，不运行 build，不提交。下文是目标合同，不能用旧实现或旧测试通过记录证明它已经成立。

## 全局图与本轮位置

本 Plan 是这一目的的唯一现役 Plan，负责图中的“写入登记 → 读取接管 → 顺序推进 → 结果交付”连续区段。上游业务提交值、Promise 或函数，下游 UI 同步读取当前值，异步调用方等待固定读取请求。此前[State 默认按需计算 Plan](261120_State默认按需计算.md)提供按需计算背景，本轮完整请求与读取范围的验收仍由本 Plan 承担；[协议记录](../todo/261121_State兼容Promise协议.md)只记录合同和状态。

```mermaid
flowchart LR
    B[业务输入] --> W[写入登记]
    W --> R[读取接管]
    W -->|只推未求值 getter| S[State.subscribe 显式订阅方]
    S -->|订阅方选择调用才读取| R
    R --> A[顺序推进]
    A -->|同步当前值| U[UI 与同步消费者]
    A -->|固定请求完整结果| P[标准 Promise 消费者]
    D[初始函数实际读取的依赖] -->|变化只登记| W
```

## 从业务读取推导责任

业务需要先显示已经算出的值，同时等待自己选中的更新完成。以下 Promise 来自函数返回，因而位于已有 `+1` 之后；若直接 `set(request.promise)`，它会覆盖旧待办，不能表达这个顺序。

```ts
const request = Promise.withResolvers<number>()
const node = createState(1)
let prefixCalls = 0
let laterCalls = 0
node.set(n => { prefixCalls++; return n + 1 })
node.set(() => request.promise)
node.set(n => n + 1)

val(node) // 2，本次读取接管 +1、Promise、+1，推进到等待处
const first = slice(node) // 等待同一成功前缀之后的完整结果
node.set(n => { laterCalls++; return n + 100 })
// 此后没有新的读取。
request.resolve(10)
await first // 11，恢复只推进已经被读取接管的范围
laterCalls // 0，新 +100 没有被读取接管
prefixCalls // 1，成功前缀没有重放
val(node) // 111，这次读取才接管并执行 +100
laterCalls // 1
```

如果在 Promise 完成前、追加 `+100` 后调用 `const second = slice(node)`，第二次读取接管了新增待办：前一个 Promise 完成后，`first` 得到 11，`second` 得到 111，`+100` 只执行一次。第一个切片不能因第二次读取而扩展自己的结果范围。

读取时机决定请求的归属与截止范围。用户用“编号”描述这一关系，目的在于区分各次读取已经接管的待办；实现不必使用计数器、编号字段或特定队列项结构。pending 恢复不能直接清空并执行当时的实时 queue，否则无人再次读取的 `+100` 会提前执行。

## 当前值、等待与待办的责任

State 按 `current → pending → queue` 表达当前值、正在等待的前项和后续函数。`current` 表示已完成值，并与原生读端共同交付，不设未完成的 undefined 占位，`queue` 是 signal accessor，`read` 必须读取它以参与响应式追踪。这些名称表达当前值、等待与后续更新的责任，不把三个槽位、单一 getter、行数或 isPending 布尔当作目的或硬性实现形状；结构是否保留取决于它能否清楚满足读取与等待行为。

| 输入或动作 | current | pending | queue |
| --- | --- | --- | --- |
| 普通值初始化或普通值 set | 立即写入输入值 | 清除旧项 | 清除旧项 |
| Promise set | 保留当下值 | 以新 Promise 覆盖旧项 | 清除旧项 |
| Promise 初始化 | 原生 async value 接管来源；首次未完成进入 NotReady | 由原生机制观察已存在的 Promise | 不运行用户计算 |
| 函数初始化 | 原生读取端尚未求值，不用 undefined 代表未完成 | 原生机制接管首次读取中的等待 | 在原生来源读端登记；不要求进入 updater 队列 |
| 函数 set | 保留 | 保留 | 追加 untracked updater，不执行 |
| 实际 read | 每个成功步骤更新当下值 | 遇等待就停 | 只消费本次读取已接管的范围 |

业务 set updater 应是纯函数，这是调用方与 State 的君子协定，不增加纯净性检测。每次登记的 updater 只执行0次或1次：未被读取接管就被覆盖可丢弃为0次；执行后的返回值、Promise 或原始业务错误由该项共享，不因等待恢复或多个 slice 重跑。相同函数 set 两次是两项，可各执行一次。tracked 初始 Source 计算另循原生语义：首次读取才执行，依赖失效无人读不算；遇原生 NotReady 挂起后，依赖就绪允许原生重新求值。不能把业务 updater 包进这种自动计算而借机重跑，也不以改任务编号伪装业务 body 重试。测试计数观察这些行为，不检测纯净性。

相对 updater 使用前一项实际完成的值，不能越过 pending 使用旧 current。Promise 等待期间没有产生新值。已成功函数、成功回调及结果对象由读取共享，不为另一个切片重跑或重建。

`val` 通过原生 async value 读取当前值：存在完成值时保留同步前缀；首次 pending 尚无完成值时抛原生 NotReady，由 Loading 接管。真正完成为 undefined 时正常返回 undefined，与尚未完成严格区分。null、false、0、空字符串同样保留。错误沿原生读取和 Promise 拒绝传播，不添加 read 模式或 StateView。

## 读取请求与覆盖的边界

每次 read 接管调用当时已经纳入的待办范围并推进它；遇 pending 就保留进度。恢复只能继续该请求已经接管的部分。第二次 read 可以接管后来追加的函数，并等待共享前项后继续自己的范围。没有新 read，新增函数只能留在 queue。

普通覆盖和 Promise 覆盖会使旧请求对当前节点失效，但不能取消已经返回的标准 Promise。旧请求仍完成自己的结果，不得将旧结果回写新节点：

```ts
const request = Promise.withResolvers<number>()
const node = createState(request.promise)
const first = slice(node)
// 此时单独读取 val(node) 会抛原生 NotReady，由 Loading 接管。
node.set(9) // current 立即为 9，旧 pending 和 queue 退出当前节点
request.resolve(3)
await first // 3，已交出的请求继续完成
val(node) // 9，旧请求不能回写
```

绝对覆盖只撤销旧 pending、queue 对当前节点的资格；已经被旧 slice 接管的范围仍完整完成，包括尚未执行的尾部函数。例如旧请求接管 Promise10 后的 +1，再 set(7)，旧 slice 仍应得到11，当前节点仍为7。不能把“覆盖可丢弃0次”扩展为取消已交出请求的尾项。

函数追加不是绝对覆盖。前例的 `+100` 属于当前节点后续待办，既不能混入旧切片，也不能像 `set(7)` 一样使旧切片消失。Promise set 则是新的绝对来源，保留 current 但清除旧 queue；需要保留前置顺序时应由函数返回 Promise。

`slice` 始终返回标准 Promise，直到本次读取的完整范围完成才结算，不能因已有 current 提前 resolve。读取或计算失败成为拒绝，保留原始原因。`State<T>` 的 then 委托内部 `_slice()`；直接 then 在真正调用时读取，await 和 Promise.resolve 按 JavaScript 的 thenable 调度调用 then，不加提前捕获补偿。对象和数组不深度展开，`{ source: node }` 保留节点身份。

## 连通的 Promise 链与同步前缀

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

## State 内部切片与外部入口

State 自身是原生 async 的 thenable，完整切片由 State 内部 `_slice()` 唯一负责。外部 `slice(s)` 与 `val(s)` 同处 `src/foundation/createState/read.ts`：slice 只委托 `s._slice()`，对应 val 委托 `s._read()` 的入口关系；then 是 State 自身的方法，也委托同一 `_slice()`，不复制接管范围、推进、等待或结算机制。`_slice()` 固定调用时的读取范围并返回标准 Promise，保持现有切片语义。一般 Source 的外部 slice 支持留待后续，本轮只覆盖 State。旧 `async/slice.ts` 与生产 `async/index.ts` 已退出，不保留独立工具实现或兼容再导出；Promise 输入桥接现位于根目录 `promise-like.ts`。read.ts 的 slice、State._slice 与 State 方法 then 已完成装配；这说明上一实现的入口已经接通并有功能证据；本轮重写阅读结构，性能方向停止，须重新验证结构和行为。已知 raw 窄边界保留 TODO，不计通过。

## 追踪与通知

初始函数是函数计算中唯一的 tracked 来源：创建时只入队，实际 read 执行时由原生机制跟踪它真正读取的依赖。依赖变化只登记重算待办，无人读取就不运行用户函数。set updater 中读取其他响应源使用 untracked 语义，不为它建立持续依赖。分支依赖以实际执行为准，不预读未执行分支，也不建立另一套依赖图。

State 自建的 collecting 也必须服从原生 untrack 与 runWithOwner 的追踪作用域。元数据读取若处于原生不追踪范围，不能仍被 State 私自登记为业务依赖。已证实的根问题会让 Controller 的 size 写成 large 后因误订阅而被撤销；修复应对齐原生追踪边界，不特判 writtenKeys、字段或相等结果，也不建立另一套历史依赖图。

queue signal 同时承接待办失效与有效异步完成的响应式发布。已有 `a=createState(1)`、`b=createState(() => val(a)*2)` 首读 b 为2，a.set(n=>n+1) 只排队仍须使 b 失效，下次读 b 才消费得4。有效 pending 完成后交由原生 async value 更新并发布，即使 queue 已空或留有尚未被新读取接管的函数；通知不能直接执行这些晚到函数。旧已覆盖请求不更新 current，也不作为当前有效值通知。这不规定克隆数组、版本字段或额外触发器。

State.subscribe 是 State 的核心通知能力：set 成立时同步推送尚未坍缩的读取函数，让订阅方决定是否读取。接到回调不等于 read；只保存 getter 而不调用它，不运行初始函数或 updater。通知载荷是 State 的读取入口，例如 `() => val(source)`；多个订阅方调用它时共同经过队列消费，共享同一更新项的一次执行与结果。不能将原始 initializer 或 updater 交给各订阅者分别执行。getter 只在实际调用时 read 并接管当时范围，不是通知时的 slice，不要求每次通知的 getter 具有相同身份。更新函数仍只归 queue 拥有，不能作为订阅载荷让通知设施代为执行。显式订阅通知、Solid UI 的 queue signal 与原生依赖收集是三个职责：前者交出读取能力，queue signal 使 UI 读取者失效，原生机制负责实际 read 的依赖收集与清理。它们不因名字相近而合成另一套依赖图。本轮目标是在 State 核心直接持有纯订阅对象并实现该合同，优先复用 FNKit EventEmitter 与 Subscription，不保存第二份业务值；纯订阅接入已实现，FNKit 无需为本次接入修改。

已有 mapper 的 untrack、显式来源跟随、默认值顺序、原始来源身份查询和 owner 生命周期继续保留；短期等待方释放不取消已交出的 Promise。

复用须核对实际求值协议。[FNKit reference](../../../fnkit/reference.md)与[公开出口](../../../fnkit/src/index.ts)提供能力查证入口，[createSubscribable](../../../fnkit/src/structure-subscribable.ts) 的初值与 set dispatcher 经 result 递归执行普通函数，set 还会同化 thenable；默认相同值不推送，可用 force:true，subscribe 的 immediately 默认 true、可设 false。因此不能把 read 普通函数或具有 then 的 State 直接作为 setter 载荷，再原样合并后声称通知仍惰性。State 需要传递的是 getter 数据，更新函数执行权留在队列；本轮优先使用 FNKit 的 EventEmitter 与 Subscription；它们原样传递 getter，只管理监听关系，不保存或求值业务值，State 的 set 与读取仍由 State 负责。必要时可修改 FNKit。

Solid RC15 的 createReaction 提供追踪回调与一次失效通知，但一次通知后需要重新追踪；类型说明不保证 tracking 回调不会在依赖变化时重跑，源码使用 Effect 承接 tracking，不能据名字推断它天然只登记而不重跑业务函数。普通 createEffect 直接运行初始用户函数会在依赖变化时自动重算，不能据此满足无人读不算。选型必须验证实际行为，不能只看 Effect 或 Reaction 名称。原生设施负责依赖收集与清理，State.subscribe 持续通知与 UI queue signal 各守职责，不复制依赖图。

## 正式阅读结构与领域交接

本轮要让读者从 Core 直接看见“写入 → 接管 → 续接 → 当前值／切片”，把复杂度放回拥有对应事实的对象，并能依靠窄接口理解其结果。目的不是降低 Core 行数、合并 getter 或追求速度；不以机械搬文件、共享整个 Core 或把旧 queue／consumption 换名达成表面拆分。已经验证的原生等待与接线算法保留，本轮不探索另一套 async 方案。

```mermaid
flowchart TB
    A[State API 与 read.ts] --> C[Core 写入 接管 续接 交付]
    C -->|prepare| O[state-origin 来源]
    O -->|稳定 OriginSeed| C
    O -->|invalidate resume 与失效 accessor| C
    C -->|固定步骤与起点| R[state-range 范围]
    R -->|完成值 前缀 声明来源| C
    O --> N[state-node 品牌与窄协议]
    R --> N
    C -->|声明实体| D[state-source 接线]
```

| 唯一载体 | 数据所有权与对外责任 |
| --- | --- |
| `state-core.ts` | current、pending、queue、declared，以及当前展示和 getter 通知。主线只组合写入、范围接管、有效完成发布与同步／切片交付；以 pending===range 判定 progress 的当前发布资格，旧 range 仍完成但不回写。保持 current/native 桥和已证原生接法，不再拥有来源计算的整套私有状态或范围游标。 |
| `state-range.ts` | 固定步骤、游标、outcome、previous、返回 State 首次选中的固定 range，以及 range 自己的原生 getter。read／readPrefix／readSource 共用同一推进进度和成功事实，不各做一条执行链；业务 updater 结果或错误只保存一次；还拥有 finished／failure，通过 progress(range,value,source) 交出成功结果，Core 仅当前 range 才 commit／follow。 |
| `state-origin.ts` | initializer、State 来源、map、sourceResult、dirty、local、inputs、returned、Reaction 与创建 owner 的清理。接口为 prepare(hasCurrent)、override(source)、follow(source)、dispose()，另有只读 dirty／seed／disposed／readsSource；来源准备交付稳定 `OriginSeed { updates, begin? }`。同一未完成消费保留 seed 身份，新来源登记才生成新 seed；begin 的成功消费事实归 origin。Core 仅按 prepare 的结果接管，不通过多次查询重建临时来源工作，也不传整个 Core 对象。实际来源变更用 invalidate、本地完成用 resume，另接失效 accessor，保持原生追踪域与直属 State 边清理。 |
| `state-node.ts` | State 品牌、识别与窄 `{ capture, watch }` 内部协议。origin／range 经此识别并捕获来源范围，不通过 runtime import 完整 State／Core 形成环。 |
| 既有 `state-source.ts` | 只为声明实体查询接线，不接管来源计算状态或严格等待算法。 |
| `state.ts` 与 `read.ts` | State 装配 `_read`／`_slice`／then／subscribe；外部 val 与 slice 同处 read.ts，分别委托，不增加平行切片机制。 |
| `promise-like.ts` 与 FNKit EventEmitter／Subscription | 继续承担已证 Promise 输入桥接和纯订阅监听，不扩大成第二份 State 值存储。 |

```text
write(input)：函数入 queue；绝对来源 origin.override，清 pending／queue，普通值 commit；通知 getter
capture()：seed=origin.prepare(hasCurrent)，仅新 seed 建范围并记 consumedSeed
           切下新增 queue 接在 pending 后；pending.readPrefix 推进可完成前缀
read()：同 Source 追踪域先登记直属依赖并读严格范围；其他场景交当前完成值／原生 display
slice()：selected=capture()；原生 resolve 只继续 selected.read 或已完成 current
```

Origin 缓存的 NotReady 由 begin 进入 Range 的真实原生 getter，不在构建阶段裸重抛；恢复在 compute 阶段通知，不能推迟到 Effect 动作阶段。runtime 依赖方向为 state.ts → core → origin／range → node，允许 type-only 反向，不允许共享大 Core 或 current／queue 跨界。Range 和 Origin 尽量独立，不让 Range 为业务项操纵 Origin 的全局收集状态；原生 observer 域根修负责 untrack 边界。

OriginSeed 是来源准备的稳定输出，不是 Core 私有字段的引用集合。range 拥有自己的未完成进度，Core 拥有当前节点的发布资格，origin 拥有来源身份与追踪生命周期；任何跨界请求都须能说清需要哪个结果，不能用上下文大包或 manager 复制所有权。

旧 Core 内范围的游标／outcome／previous 迁入 range，旧 initializer／inputs／returned／Reaction 状态迁入 origin，原 runtime 品牌与内部捕获依赖由 node 接管。清理结束时这些事实各有唯一拥有者，Core 不再逐字段操作 origin／range 内部状态，也不保留旧分支作兼容。拆分后的代码和注释必须共同说明黑盒输入、输出与必要限制，不能每次理解一个步骤都要求读者绕回大 Core。

## 删除没有实际消费的 State 选项

已核查非测试消费：State.unobserved 没有调用，现有 observe 递归只为它存在；State.loadingValue 也没有非测试调用，插件使用的原生 Signal.loadingValue 不属于 State 选项。这两个选项的测试准备经独立审查后，公开承诺、实现、专用 observe 递归和仅为此服务的字段已退出。原生 Signal 的选项不删、不因同名波及插件。

真正创建 owner、ownedWrite、ref／stat、owner 卸载取消、参与真实运行的 raw memo／shadowProps、声明查询 metadata_source／propDefinition 原 Source 实体、默认 NotReady／Loading／错误、派生切片20、updater0／1次、结果对象身份、subscribe 与 then 都必须保留。name／equals 转发成本低，不为删除而删除。尚未使用、只为想象未来且实现困难的边际组合退出，只在负责声明的必要注释／TODO 说明限制；synthetic 测试本身不构成保留复杂能力的消费者证据。真实生产运转必需的行为不能借“边际”删除，已接受的 raw 窄边界也不扩大或假装修复。

## 实施顺序、验证与停止

1. L1 先准备测试与变更注释，独立核对选项消费证据和新结构边界；删除 State.unobserved／loadingValue 的公开承诺与对应验证，不移动原生插件合同。按用户的最新边际裁决清理仅想象未来的复杂组合，真实核心测试继续约束实现。
2. 保留现有 native 接线，先分离 node 品牌／窄协议消除 runtime 环，再让 range 闭合固定进度，origin 闭合来源与 owner；Core 使用稳定 OriginSeed 接管范围。每个阶段以实际依赖和生命周期核对，不按搬走的行数验收。
3. Core 收口到写入、prepare、范围接管与续接、有效发布、当前值／切片及 getter 通知。删除被新拥有者接管的字段和重复接口，检查 read／readPrefix／readSource 共享结果，不允许 Core 继续以字段操作穿透黑盒。
4. 运行核心行为与真实浏览器验证，再完成整体单测、浏览器、类型及差异检查；独立检查数据所有权、最小接口、注释与实际依赖是否一致。当前停止性能方向，不以旧性能采样或新跑分为本轮交付目标；后续只有用户重新授权才恢复性能工作。

验收必须同时覆盖以下结果与反例：

- 普通值直接覆盖；Promise 覆盖保留 current 且清旧 queue；函数只追加。构造未被读取接管的旧函数计数，证明覆盖后它执行0次；旧 slice 已接管的尾项仍完成。
- 初始函数和 updater 在创建、set、无人读取的依赖变化期间调用数为零；首次实际消费一次，重复读取不重复；updater 内部读取不会留下追踪。
- a 初值1、b=state(()=>val(a)*2)已读2，a.set(Promise10)后 slice(b) 必须等并交付20；同步前缀可仍为1/2，不能冻结2使切片提前完成。
- untrack／runWithOwner 内的元数据读取不被 collecting 误登记；Controller.size 的本地 large 不因这类误依赖被撤销。
- 完整验证 1 → +1 → Promise10 → +1 的 current2 与 slice11，并验证后加 +100 无再读不执行、下次读111，以及有第二次 slice 时旧11/新111。
- 每个业务 updater 执行0次或1次，业务错误、返回 Promise 等待与多个 slice 不重试；tracked Source 遇 NotReady 则按原生机制恢复；相同函数登记两次按两项分别计数，不检测纯净性。
- set 成立时 subscribe 收到未求值 getter，回调只保存 getter 不执行计算；真正调用才读取。显式通知独立于 UI queue signal 与原生依赖追踪，不直接把 getter 或 State 交给会 result/thenable 同化的 setter。
- 旧 slice 在普通值和 Promise 覆盖后仍交付自己的结果，旧成功不能回写当前节点；成功前缀、回调、mapper 和对象身份共享，不重算。
- 真实 Loading 在首次 pending 显示等待、完成后恢复；tracked 初始来源在依赖就绪后可按原生规则重新求值，动态分支切换清理旧依赖边。不能以只在普通 current 上 catch／fallback 代替原生 async 读取通过。
- 业务 updater 真实 throw 后，同项错误由后续 val／slice 共享，计数仍为1；分别捕获各次失败，不把同步 throw 后不可达的 slice 当作已测试。
- 首次 pending 的 val 抛原生 NotReady；完成 undefined、null、false、0、空字符串不误判。真实错误保持传播与拒绝，不能被默认值或无值判断吞掉。
- 显式来源与 mapper、分支依赖、equals、默认值、原始来源身份、owner、History 与 Effect 的实际行为按其原有目的验证，不以旧内部结构自证。
- 外部 slice 与 val 同处 read.ts；旧 async/slice.ts 不留实现或兼容再导出。then 是 State 方法，与外部 slice 一样仅委托 State._slice，不新增平行切片机制或扩大到一般 Source。
- then 时序、Promise 拒绝原因、对象字段引用和标准 Promise 已结算结果保持固定。

关键行为碰壁先回查负责层；未使用且难实现的边际保留反例与限制，测试全绿是表现，不能为此重新塞入完整性机制。

遇到无人读取仍运行 +100、旧 slice 被新 read 扩展、后继越过 pending、首次无值被强制替成 undefined、旧请求回写覆盖、重复计算成功步骤，立即停止受影响的实施并纠正责任，不放宽测试。

## raw Solid 闭包的窄互操作边界

普通 raw Solid 来源仍在核心支持范围：首次实际读取建立原生追踪，raw 失效但无人读取时只登记 dirty，用户计算调用数保持1；再次实际消费来源才重算。动态分支依赖清理、State 直接来源与显式订阅通知也继续验收。

已知限制只发生在这个连续过程：raw 闭包首次读取建立追踪 → raw 变更使计算 dirty、期间无人读 → State 本地绝对覆盖 → 尚未实际重新执行来源以重建原生追踪 → raw 再变。此时可能继续保留本地值，不能保证第二次 raw 变化撤销本地覆盖。这不是整个 raw 来源不支持，也不能写成来源之后永久断开。何时实际重读来源并重建追踪，须以最终源码实测为准，不承诺任意一次 val 都会重建。

[原生最小实验](../../agents/run/state-rebuild/raw-native-audit/native-only.ts)与[开发模式结果](../../agents/run/state-rebuild/raw-native-audit/results-dev.json)显示：原生 memo 未读变更期间调用数保持1，再读后调用数为2；门控重新登记而不实际读取 raw 时，后次通知可保持1、本地值保持9。这是原生行为边界的证据，不等于完整 State 重组已经通过。

用户接受此窄互操作限制。已对 Foundation 的 propDefinition／propsDeclaration，以及 Status、Loop、Popover 做消费者核验，未发现常用内部自包含路径触发该组合；PropsController 的外部来源仍可组成它，不能据此保证业务永不遇到。不给业务加补偿，不建立历史依赖图，不提前运行来源，也不新增 interop API。

对应边界测试已明确标为 TODO，不计入通过数；普通 raw 懒计算、动态分支与 State 直属订阅的核心测试正常通过。接受限制不等于修复该边界，当前性能方向停止。

## 当前状态与原生默认边界

用户已明确采用原生 async 默认行为，首次 pending 进入 NotReady／Loading；不再要求未完成时返回 undefined。真正完成为 undefined 才正常交付，`val(pendingState, 0)` 在首次等待时也不能提前选0。派生计算读取未就绪来源时传播等待，由原生机制在依赖就绪后恢复，不把占位 undefined 代入算术。State<T> 的 T 继续表达完成值，slice 返回 Promise<T>；不因 pending 给同步读取强加可选类型，不新增 StateView 或第二 read 模式。

已存在的 Promise 可由原生 async 设施观察，读前兑现与读取时的可见性沿用原生调度，不另造“必须先读才允许监听”的规则或新 Promise 包装。此前未读 Promise 的二择一问题退出；当前没有需要用户重新选择的行为分叉。具体接入须以原生行为和真实 UI 证据验证。

正式 Core／Origin／Range／node 已落盘，读 Core 可直接沿写入、接管、续接到当前值与切片；范围进度、来源生命周期和节点协议各有拥有者。原生接线沿用已证明算法，current/native 及公开 delivery Memo 保留，不宣称全 native-only。settled／notify／waited／seedPending 已退出。

新结构检查为整体771通过、2失败、1TODO，浏览器455通过，类型与差异检查退出0。State范围174通过、2失败、1TODO。两项失败分别是异步自动动作 `[2,4,4]`（mapper未重跑）和 History.prev 实际5、预期2；它们未解决，断言未改绿，影响应随代码交接。raw窄边界另为已接受的TODO，不计通过。旧776／455功能证据仅属前阶段。

本阶段按用户“尽快交出清楚可接手代码”收口，不以全绿为阶段完成条件；这不改变两项行为应正确的合同，也不把失败自动降为不重要。性能方向已停止。具体当前阅读入口、已撤选项、日志与限制见[实施详情](../../agents/运行方案/261122_State等待完成值并兼容Promise协议_实施详情.md)。测试仅提供证据，不以测试数或结构数字证明设计清楚。

此前 760 项单测、453 项浏览器测试、类型与差异检查以及 9 项性能检查，是旧语义版本的历史证据，不证明本合同已实现或本轮测试通过。旧性能采样总耗时 194.13 秒，热 val 与两层整链曾较更早阶段中位值慢约 14.6% 与 18.6%，保留事实，不将其改写为新方向通过。

[旧单测日志](../../agents/run/state-request-inputs/final-facade-unit.log) · [旧浏览器日志](../../agents/run/state-request-inputs/final-facade-browser.log) · [旧类型检查](../../agents/run/state-request-inputs/final-facade-type-check.log) · [旧性能结果](../../agents/run/state-performance/2026-11-22T04-20-26-986Z/results.json)

本轮依据[仓库 Agent 入口](../../AGENTS.md)、[AI Rules 入口](../../../ai-rules/AGENTS.md)、[任务分工](../../../ai-rules/rules/Agent-任务分工.md)、[Plan 写法](../how-to-write-plan.md)、[Guide 写法](../how-to-write-guide.md)与[第一性原理](../../../ai-rules/rules/Code-第一性原理.md)执行。文档作者和测试作者分别施工，独立约束与语义审查者在修改前交约束、修改后阅读全文复查并复述 Plan；主 Agent 汇合交付，不把作者自查写成独立审查。
