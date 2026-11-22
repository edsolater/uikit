# State 契约

State 通过原生 async value 向业务交付完成值，并通过标准 Promise 交付一次读取的完整结果。本文定义 State 的公开行为；状态与阶段边界见[唯一现役 Plan](../../../docs/plans/261122_State等待完成值并兼容Promise协议.md)。用法见 [State API 契约与示例](../doc/State%20API契约与示例.md)，因果说明见 [State 默认惰性设计](../doc/State默认惰性设计.md)。

## compute 与 sideEffect

本节是已确认的行为契约。实现差异列在本节末尾，示例同时表达后续验收预期。

### createState 的参数识别

智能判断由 createState 工厂负责，内部使用统一的对象配置。

```ts
createState(sideEffect)
createState(sideEffect, options)
createState(compute, sideEffect)
createState(compute, sideEffect, options)
```

三项参数时，第三项按 options 解析。位置明确的 compute 优先于 options 中的构造别名，未选中的项不执行。两项参数时检查第二项：
State、PromiseLike、State 数组和函数按 sideEffect 来源处理；
普通对象字面量具有任意一个允许的 option key 时按 options 解析，否则作为 sideEffect 值。
公开 key 包括 name、equals、ownedWrite、map、plugin 及四个构造取值 key；Core 内部 onValueChange 不参与工厂判定。
key 按存在性判断，`{ name: undefined }` 仍是 options，`{}` 本身不构成 options。

例如 `createState(3, { count: 10 })` 的第二项是对象数据；
`createState(3, { equals: false })` 则表达 sideEffect 值 3 与选项。
`createState(3, value => value + 1, {})` 的第三项因位置明确而是 options。

工厂把识别结果整理为 compute、sideEffect 与 options 三个角色，再组装 Core 的对象入参。
Core 不承担参数个数或 options 痕迹的判断。本轮实现范围仅限工厂。

### 构造取值的 option

四个 key 提供同一构造阶段的输入，优先级从低到高为
`default` → `initialValue` → `onInit` → `compute`。
按 key 是否存在选择最高优先级的一项；明确的 `undefined` 也是输入。
只消费选中的项，其他项不执行。

| key | 输入语义 |
| --- | --- |
| `default` | 值，函数作为数据保留 |
| `initialValue` | 值，函数作为数据保留 |
| `onInit` | 在构造阶段调用的取值函数 |
| `compute` | 值、函数、State 或 State 数组，解出其中的值；函数在构造阶段调用 |

State 也是值的一种。选中项统一承担构造取值的职责，并收集实际读取的直接依赖。
`compute` 是最具体的构造取值表达，运行时只执行一次。

### 两者的独立职责

| 阶段 | compute | sideEffect |
| --- | --- | --- |
| 构造 | 执行一次，取得构造结果并收集依赖 | 普通值同步写入；函数登记待办 |
| 首次读取 | 复用构造结果 | 执行函数待办，接收 compute 的完成值，并收集自身依赖 |
| 读取前依赖变化 | 构造计算不重跑 | 尚未消费的首次待办留给首次读取 |
| 已读取后依赖变化 | 已收集依赖用于安排 sideEffect | 登记下一次待办，实际读取时再执行 |
| 没有新待办时重复读取 | 复用结果 | 复用上次完成结果，函数不重跑 |

compute 的职责有两项：提供构造时的取值结果，以及发现以后触发 sideEffect 的依赖。
它的依赖变化只触发 sideEffect 待办，compute 本身不再执行。
sideEffect 函数每次接收同一份 compute 完成值；compute 返回 Promise 时，需等其完成后再传入。

sideEffect 在每次实际执行时也收集依赖。构造阶段收集的依赖保持有效；
sideEffect 的分支依赖按每次实际执行更新，退出的分支解除订阅。
两者共同用于安排后续读取。依赖通知本身不调用 sideEffect。

`val`、`slice` 和界面自动消费都属于读取。自动消费者真正读取时可以执行待办；
只订阅、收到依赖通知或调用 `flush()` 不构成业务值读取。

### 执行顺序的验收示例

```ts
import { createState, flush, val } from '@edsolater/uikit'

const a = createState(1)
let computeCalls = 0
let sideEffectCalls = 0
const b = createState(previous => {
  sideEffectCalls++
  return previous + 1
}, {
  compute: () => {
    computeCalls++
    return val(a)
  },
})
// 构造完成，当前值为 1，computeCalls 为 1，sideEffectCalls 为 0。

a.set(50)
flush()
// b 尚未读取，computeCalls 仍为 1，sideEffectCalls 仍为 0。

val(b) // 2，首次读取执行 sideEffect，接收构造得到的 1。
val(b) // 2，复用完成结果，sideEffectCalls 仍为 1。

a.set(100)
flush()
// computeCalls 仍为 1，sideEffectCalls 仍为 1，仅登记了待办。

val(b) // 2，sideEffect 仍接收构造时 compute 的完成值 1，sideEffectCalls 为 2。
```

这里上游的 `100` 仅用于触发后续 sideEffect。它不会让 compute 再求值，
也不会自动成为新的当前值。

sideEffect 自身读取的来源同样可以触发更新：

```ts
const input = createState(1)
const offset = createState(10)
const node = createState(previous => previous + val(offset), {
  compute: () => val(input),
})
val(node) // 11，同时建立对 offset 的读取依赖。
offset.set(20)
flush()
val(node) // 21，sideEffect 仍接收 compute 的 1；构造时对 input 的依赖仍然有效。
```

### 当前值与异步结果

构造取值完成后，再处理第一项 sideEffect。直接值同步覆盖构造结果，
包括 `undefined`、`null`、`false`、`0` 和空字符串。

```ts
const node = createState(undefined, { compute: () => 3 })
val(node) // undefined，构造时的 3 已被明确的 undefined 同步覆盖。
```

尚未有完成值时使用内部 `unsettled` 标记，读取交给原生 NotReady。
有完成值且新请求等待时，val 交付当前完成值，slice 等待当次选定的完整工作。
Promise 完成后才替换当前值，已经交出的切片保留所选请求。

### 实现状态

工厂的参数识别、四个 option key 的选择与来源解析已实现。
compute 构造时只执行一次并收集依赖；首次读取执行 sideEffect，随后依赖变化只安排待办。
compute 的固定依赖在 sideEffect 切换分支后仍有效。入口 23 项行为测试通过。

全量单测仍有 5 项既有映射差异，见下文“工具层映射”。这些断言保持可见，不计作通过。

## 接手阅读的入口

[createState()](./tools/createState.ts) 构建新的 [State 实例](./core.ts)。[isState()](./core.ts) 识别实例，[state()](./tools/state.ts) 取得来源对应的实例。构建入口统一 compute 的输入形式，实例在构造时调用一次，随后负责写入与读取。接受 Source 的入口直接接收实例，接受 accessor 的入口使用实例的稳定读取函数 `.accessor`。写入登记更新，读取时 State 实例固定本次范围。只有当前范围可以发布完成值。同步读取得到已完成的前缀，切片等待本次范围的最终结果。

- Step／Steps 内部公约集中在 [state-steps.ts 的 TodoDispatchStep 定义](./state-steps.ts)；该文件负责按序执行本次读取选中的步骤。
- State 实例用 `#dependencies: State[]` 保存直接依赖的 State。读取函数实际执行时记录依赖，依赖变化只登记下一次读取的工作。
- 读取返回的 State 时，Steps 只取得本次结果的读取函数。组件通过 `val` 读取状态值，由组件层决定属性如何合并。
- [read.ts](./read.ts) 放 val 与外部 slice，分别委托 `_read`／`_slice`，then 是 State 方法。

构建入口统一 compute 的调用形式并安装插件。Core 持有完成值、待办、读取范围和依赖订阅。
Steps 执行步骤，保存每一步的结果，并在同一执行作用域内登记依赖、处理原生等待。
来源和相对更新使用同一种步骤协议。通知只登记工作，读取时才推进；工具层的映射先转换成普通 sideEffect。
尚无完成值以内部 `unsettled` Symbol 表示，完成为 `undefined` 是有效结果。

## 选项与已知边界

StateSolidjsOptions 提供 name、equals、ownedWrite。State.unobserved 与 State.loadingValue 已撤销，
插件直接使用的原生 Signal.loadingValue 不受影响。

已有完成值时，val 继续交付可完成前缀，slice 等待本次选定的全部工作。
当前 `isPending(node.accessor)` 不报告这种保留前缀的后续等待，项目生产代码没有消费此入口；
对应浏览器测试保留原断言并失败。首次无完成值仍抛原生 NotReady，由 Loading 接管。
原生闭包失效后尚未读取便绝对覆盖的互操作边界，仍保留一项 TODO。

本轮全量单测 799 项通过、5 项既有映射差异失败、1 项 TODO；类型检查通过。
入口 23 项行为测试通过。本轮浏览器测试 454 项通过、1 项既有 isPending 失败，见[浏览器记录](../../../agents/run/state-rebuild/compute-dependencies-final-browser.log)。
[单测记录](../../../agents/run/state-rebuild/compute-dependencies-unit.log)与
[类型检查记录](../../../agents/run/state-rebuild/compute-dependencies-type-check.log)保留本轮证据。

## 存值、等待与后续函数

State 需要分别承担完成值交付、未完成请求续接和未读更新登记。current、pending、queue 是当前实现中承载这些责任的名称，不规定三个物理容器或数量。queue signal 使读取者感知待办变化；实际读取固定当时范围并推进。首次等待交给原生 NotReady，不用 undefined 占位。

- 普通值初始化或普通值 set 直接写 current；普通 set 清除旧 pending 与 queue。
- Promise set 保留 current，以新 Promise 覆盖 pending，清除旧 queue。Promise 初始化按需登记初始异步来源，不据此断言创建时计算或发布。
- sideEffect 函数属于 tracked 来源，创建时不执行；不要求与业务 updater 存放在同一个容器。实际读取运行时由原生机制追踪依赖，依赖变化只登记待办，无人读取不重算。
- 直接传入的 State 在创建时就是已知依赖。sideEffect 函数执行前，其闭包中的依赖尚未建立。首次读取前若已写入覆盖值，读取覆盖值也不会执行未消费的 sideEffect 函数来探查依赖。
- 函数 set 只追加 untracked updater；它内部的响应式读取不建立持续依赖。
- 成功步骤交出实际结果，后继 updater 使用前项完成值；遇 pending 停止，不能拿旧 current 跳过前项。成功函数、成功回调与结果对象不重复计算。

```mermaid
flowchart LR
    subgraph State[State]
      Q[queue signal] -->|读取并接管范围| R[read]
      P[pending] -->|完成后续接已接管部分| R
      R --> C[原生 async value]
      R --> W[本次完整请求]
      C -->|原生异步更新通知| V
    end
    C --> V[val 同步交付]
    W --> I[State._slice]
    X[外部 slice 与 State.then] -->|仅委托| I
    I --> S[标准 Promise]
```

业务 set updater 应是纯函数，这是调用方与 State 的君子协定，不增加纯净性检测。每次登记的 updater 只执行0次或1次：未被读取接管就被覆盖可丢弃为0次；执行后的返回值、Promise 或原始业务错误由该项共享，不因等待恢复或多个 slice 重跑。相同函数 set 两次是两项，可各执行一次。tracked sideEffect 计算另循原生语义：首次读取才执行，依赖失效无人读不算；遇原生 NotReady 挂起后，依赖就绪允许原生重新求值。不能把业务 updater 包进这种自动计算而借机重跑，也不以改任务编号伪装业务 body 重试。测试计数观察这些行为，不检测纯净性。

## 同步读取与完整请求

val 和节点调用通过原生 async value 读取：存在完成值时交付同步前缀；首次 pending 尚无完成值时抛原生 NotReady，由 Loading 接管。真正完成 undefined 正常返回 undefined，null、false、0、空字符串同样保留。真实异常仍传播，slice 以原始原因拒绝，不添加 read 模式或 StateView。

slice 在调用时接管完整待办范围，统一返回标准 Promise，等该范围全部完成才交付；current 已存在不能使它提前结算。pending 恢复只继续已接管范围，其后追加但没有新 read 接管的函数不执行。第二次 read 可以接管后加函数，并等待共享前项后继续自己的范围；旧 slice 的结果范围保持固定。编号只描述归属与截止，不约束内部字段。

例如 1 → +1 → 函数返回 Promise10 → +1，第一次 val 得 current2，first slice 等待11。随后追加 +100 且不再读取，Promise 完成后 first 为11，+100调用为0；下一次 val 才执行并得到111。若追加后、完成前已有 second slice，则 first11、second111，成功前缀与 +100 均只算一次。直接 set(Promise) 是覆盖，不能替代例中函数返回 Promise。

普通值与 Promise 覆盖使旧请求对当前节点失效，不取消已经返回的 Promise。旧请求继续完成，但不能回写当前值：先 slice 待完成3、再 set(7)，旧 slice 最终3，当前仍7。函数追加没有绝对覆盖语义。

绝对覆盖只撤销旧 pending、queue 对当前节点的资格；已经被旧 slice 接管的范围仍完整完成，包括尚未执行的尾部函数。例如旧请求接管 Promise10 后的 +1，再 set(7)，旧 slice 仍应得到11，当前节点仍为7。不能把“覆盖可丢弃0次”扩展为取消已交出请求的尾项。

## 连通的未完成 Promise 链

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

## 显式订阅与响应式发布

queue signal 必须让消费者感知登记失效与有效完成。`a=createState(1)`、`b=createState(() => val(a)*2)` 首读 b 为2；a.set(n=>n+1) 只入队，仍须使 b 失效，下次读 b 才消费 a 得4。只观察 current 会让 b 卡在旧缓存。

有效 pending 的结果仍属于当前节点时，原生 async value 接收成功结果后须让响应式消费者感知状态变化，即使 queue 为空或有未被读取接管的晚到函数。发布不等于执行这些函数。已被绝对覆盖的旧请求不更新 current，也不能作为当前有效值通知。此责任不要求克隆数组、版本字段或第二套触发器。

set 是普通实例方法，使用 `count.set(value)` 调用；作为回调时用 `value => count.set(value)`，不直接传递 `count.set`。

State.subscribe 是 State 的核心通知能力：set 成立时同步推送尚未坍缩的读取函数，让订阅方决定是否读取。接到回调不等于 read；只保存 getter 而不调用它，不运行 sideEffect 函数或 updater。通知载荷是 State 的读取入口，例如 `() => val(input)`；多个订阅方调用它时共同经过队列消费，共享同一更新项的一次执行与结果。不能将原始 sideEffect 或 updater 交给各订阅者分别执行。getter 只在实际调用时 read 并接管当时范围，不是通知时的 slice，不要求每次通知的 getter 具有相同身份。更新函数仍只归 queue 拥有，不能作为订阅载荷让通知设施代为执行。显式订阅通知、Solid UI 的 queue signal 与原生依赖收集是三个职责：前者交出读取能力，queue signal 使 UI 读取者失效，原生机制负责实际 read 的依赖收集与清理。它们不因名字相近而合成另一套依赖图。本轮目标是在 State 核心直接持有纯订阅对象并实现该合同，优先复用 FNKit EventEmitter 与 Subscription，不保存第二份业务值；纯订阅接入已实现，FNKit 无需为本次接入修改。

固定初值的 equals、有效值去重、插件 History 与 Effect 的实际动作继续按其原业务目的验收，不能把每次订阅 getter 通知当作完成值已经改变。

FNKit createSubscribable 的 result 求值和 thenable 同化不能直接承载普通 getter 或 State；State 要保存 getter 数据、保留 queue 对更新函数的唯一执行权，具体适配须验证而非原样合并。原生 createReaction 的一次通知后须重新追踪，不代表 tracking 回调绝不会在变化时重跑；createEffect 直接运行用户计算会自动重算。具体接法均须验证不造成逻辑更新项重试。契约查证与实施边界见唯一 Plan。

# 来源与完成值

- `state(input)` 表达取得、跟随来源与展示计算；返回完整 State，按只读方式使用是约定，不额外限制写入。转换具有幂等性：`const node = state(input)` 之后，`state(node) === node`，插件也随原节点保留。需要调用方主动建立并控制根节点时使用 `createState`。
- `state(input, { defaultValue })` 创建带默认值的独立节点，来源完成为 `null` 或 `undefined` 时选用默认值；`false`、`0` 和空字符串保留。来源与默认值的后续变化持续传入，写入该节点只改变自身。函数默认值在选中且实际读取时执行，未变化时复用结果。异步来源按来源协议完成后判断是否回退。空 options 与省略 options 一样保留已有 State 的身份。
- `withDefault(input, defaultValue)` 表达给来源补默认值，接受普通值和 State 等来源，内部只转交 `state(input, { defaultValue })`。默认判断、异步处理和持续跟随由 state 保持唯一实现。
- `state(fn)` 登记计算来源，按需求值并跟随函数内的真实依赖。交付函数数据使用 `state(() => handler)`，实际完成值为 handler，不再执行它。`val(handler)` 仍直接保留普通函数值。
- State 保留当前原始 Source。拥有 State 的内部设施可通过 [state-source.ts](./state-source.ts) 读取该来源。例如，受控 Props 可以区分显式声明的 `undefined` 和当前读得 `undefined` 的 State。此 accessor 仅供内部使用。
- `state(input, mapper)` 接收普通来源或已有 State，返回独立的映射节点；对象第二参数支持 `{ map, defaultValue }`。map 是工具层的增强配置，转换为普通 sideEffect 执行；其中读取的 State 和原生响应值都参与依赖追踪，mapper 返回的 State 或 Promise 继续沿同一读取链跟随。
- `state(base, mapper)` 通过 `createState(base, { map: mapper })` 创建节点。工具层复用来源节点，将 `() => mapper(val(base))` 交给 State；Core 不接收 map，不保存映射配置，也不另设映射执行步骤。转换函数按需执行，依赖随实际读取建立。
- 从 State 继续派生时，mapper 在实际读取时执行。映射保留 mapper 交回的结果或 Promise 身份，再递归读取完成值。若 mapper 返回 U，派生节点类型为 `State<Val<U>>`，后继 mapper 接收完成值。Promise 兑现为 State 后继续跟随该视图的变化。完成值相等时沿用已有发布结果，消费者动作仍可去重。
- `val(input, defaultValue)` 递归取得完成值，只在结果为 `null` 或 `undefined` 时选用默认值。省略默认值则保留原值。函数默认值仅在选中时执行，其结果沿同一协议读取。

## State 的内部切片入口

State 自身是原生 async 的 thenable，完整切片由 State 内部 `_slice()` 唯一负责。外部 `slice(s)` 与 `val(s)` 同处 `src/foundation/createState/read.ts`：slice 只委托 `s._slice()`，对应 val 委托 `s._read()` 的入口关系；then 是 State 自身的方法，也委托同一 `_slice()`，不复制接管范围、推进、等待或结算机制。`_slice()` 固定调用时的读取范围并返回标准 Promise，保持现有切片语义。一般 Source 的外部 slice 支持留待后续，本轮只覆盖 State。旧 `async/slice.ts` 与生产 `async/index.ts` 已退出，不保留独立工具实现或兼容再导出；Promise 输入桥接现位于根目录 `promise-like.ts`。read.ts 的 slice、State._slice 与 State 方法 then 已完成装配；入口已接通；正式阅读结构已落盘，可从 State 实例的读写方法接手阅读；当前验收结果与已知差异统一见“实现状态”和“选项与已知边界”。

## Promise 协议与生命周期

State<T> 的 T 表达完成值，then 委托内部 `_slice()`。直接 then 在实际调用时读取；await 与 Promise.resolve 按 JavaScript thenable 调度调用 then，不承诺在 Promise.resolve 的调用行已读取。标准 Promise 结算后保持结果，不要求不同 slice 具有相同 Promise 身份。

普通对象和数组不遍历属性，`{ node }` 保留节点身份。等待方退出不取消已经交出的标准 Promise；State 的来源仍遵循创建 owner 的生命周期。来源持续跟随、默认值顺序沿用各自合同；mapper 作为 sideEffect 参与追踪，不再保留旧的 untrack 规则，不以旧内部工作对象组织绑定未来实现。

## 原生追踪作用域

State 内部 collecting 必须与原生 untrack／runWithOwner 的追踪作用域一致；原生不追踪的元数据读取不能被自建收集器登记为依赖。Controller 本地 size=large 不应因这类误订阅而撤销。按追踪边界修复，不特判字段、writtenKeys 或比较结果。结构与状态数量服从正确行为，不是独立验收目的。

## raw Solid 来源的已知窄边界

raw 闭包首次实际读取建立原生追踪，随后失效无人读只登记 dirty，实际再消费才重算；动态分支清理与 State 直接来源通知继续属于核心合同。

在“首次读取建追踪 → raw 失效无人读 → State 本地绝对覆盖 → 未实际重新执行来源重建追踪 → raw 再变”的组合下，可能保持本地覆盖值，不能保证这次 raw 变化覆盖它。用户已接受此窄限制，不扩大为不支持 raw；何时真正重建追踪以最终源码实测为准，不能承诺一次 val 必然重建。

本轮不以历史依赖图、提前执行来源、新互操作 API 或业务补偿绕过该边界。相关测试已显式记录 TODO，不计作通过；入口归一、compute 依赖收集与首次读取执行已完成，其他已知差异见“选项与已知边界”。证据与消费者核验见唯一 Plan 的对应章节。

## 原生异步接入边界

已经存在的 Promise 由原生 async 设施观察，完成可见性与通知沿用原生调度；不人为规定首次 read 前不得观察，也不为此另建 Promise 或制造待用户选择的时间规则。原生读取端须真实接入 NotReady、Loading 与错误，不能以普通 JavaScript current 加 catch／fallback 仿造原生完成状态。queue signal 负责待办失效，不代替原生 async value。

本轮 State 生产重组已落盘，接口已接通，完整行为仍待验证；原型结果不能代替全量证据。没有第二 read API 或 StateView，业务组件不承担补偿。原生初始来源与更新项的边界、首读 Loading、成功前缀与严格切片均须由行为和浏览器证据证明。

## 原生等待与完成值类型

`val(pendingState, 0)` 在首次未就绪时同样抛 NotReady，完成 null／undefined 才选默认值。派生计算读取未就绪来源时传播原生等待，不把 undefined 代入算术形成 NaN。State<T> 的 T 继续表达完成值，slice 返回 Promise<T>；不因等待给同步读取增加 undefined。

依赖、订阅和待办由 State 实例持有，Steps 管理一次读取选中的工作。业务 updater 至多执行一次、错误缓存与 tracked Source 的原生异步恢复分别由测试证明。生产完成状况以实施详情和验证证据为准。


## map 的工具层边界与当前差异

`createState` 工具的 EnhancedOptions 可以接受 map；State 实例的构造配置只理解 sideEffect、compute 和原生配置。map 在工具层转换为读取来源后进行转换的普通 sideEffect，不成为 Core 的特殊能力。转换里的响应式读取与其他 sideEffect 一样建立依赖，返回 State 时继续跟随返回节点。

转换函数未执行前，函数内的来源尚未被发现；首读前的本地覆盖不会为了发现依赖而提前执行转换。字段 getter 在转换期间读取其他 State 时，则按真实读取建立依赖，后续可以切换来源。

当前全量测试仍保留以下旧映射预期作为差异证据：首读前跨未执行的转换传播失效；首次映射在上游等待时先显示上游旧值；映射函数尚未成功返回时固定旧上游的异步切片。普通 sideEffect 尚未提供这些特殊行为。本轮不通过向 Core 恢复 map 分支或删除这些失败测试来掩盖差异。
