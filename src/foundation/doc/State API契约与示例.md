本文整理 State 的业务 API。读写与切片章节按已确认的新合同说明目标，生产实现已获准并正在按[唯一现役 Plan](../../../docs/plans/261122_State等待完成值并兼容Promise协议.md)重组；其余独立 API 保留既有职责。State 的 val 读取当前完成值，首次 pending 无值抛原生 NotReady，由 Loading 接管；完成 undefined 正常返回，错误仍须传播。

# 基本概念与入口

| 概念           | 含义                                                       |
| -------------- | ---------------------------------------------------------- |
| `State<T>`     | 可读取、可修改、可派生的状态                               |
| `Source<T>`    | 接受普通值、State 或 Promise 的输入类型，供组件 props、函数参数使用 |

业务常用 API 可从包根导入；仓库内部也可以从所属领域导入：

```ts
import { createState, state, val, set, slice, source, withDefault, createEffect, flush } from '@/foundation'
import { snapshot } from '@/capabilities/snapshots'
```

## 直接使用字段节点

```tsx
import { Text } from '@/components'

const data = createState(() => ({ label: '帮助说明', items: [1, 2] }))
const label = data.label // 这里只取得 State，不执行对象来源。
label === data.label // true，同一字段是同一节点。
val(label) // '帮助说明'，实际读取才计算。

const Content = () => <Text>{data.label}</Text>

data.set({ label: '更新说明', items: [3] })
val(label) // '更新说明'，父值替换后继续跟随。
val(data.items.length) // 1
```

字段本身仍是 State，可直接交给 JSX 或其他接受 State 的入口。显式读取用 val，等待完整异步结果用 slice。字段 set 把更新转交给父节点，保留相邻字段和此前的对象。真实 State 成员和插件成员优先于同名值字段，未知 Symbol 与对象字段枚举不纳入字段节点能力。

普通 State 的父值或中间字段暂时为空时，可以连续取得已声明的字段。已有节点会跟随之后的值。需要持续返回空值的只读来源时，可从 `@/foundation` 导入 `undefinedState`，它的普通属性链复用同一实例，任何一级调用 `set` 都会立即抛错。

来源需要继续传递时保留 Source，在最终消费处读取。读取发生在响应式计算中时，会建立该计算对来源的依赖；保存 `val(input)` 得到的值，不会让这个变量自动跟随来源变化。

`createState` 的 sideEffect 函数按需计算。实际读取才执行该函数，依赖未变化时重复读取复用同一个结果。`state` 将来源、映射与默认值统一接入同一条节点计算链。两个入口返回完整 State。createState 表达主动创建受控根节点，state 表达取得、跟随或展示计算；state 按只读方式使用属于约定，不依赖额外类型或禁止 set。

# 创建与读写

以下示例使用 `const count = createState(1)`。

createState 支持一项 sideEffect、sideEffect 加 options，以及 compute 加 sideEffect（可再带 options）。
两项参数按第二项的公开 option key 识别；State、Promise、State 数组和函数保持来源语义。
三项参数的最后一项直接作为 options。完整判定见 [参数识别契约](../createState/SPEC.md#createstate-的参数识别)。

sideEffect 可以是值、State、State 数组、Promise 或函数。
普通值在构造时同步写入，函数在首次读取时执行。存在 compute 时只追踪 compute，sideEffect 的额外 State／原生 signal 读取不订阅；没有 compute 时才追踪 sideEffect，动态分支按实际读取清理。

构造取值的四个 option key 按 `default`、`initialValue`、`onInit`、`compute` 递增选择。
前两项表达值，onInit 表达函数，compute 接受值、函数或 State 并解值、收集依赖。
函数 compute 在构造时只执行一次，依赖变化只安排读取时的 sideEffect；直接 State 或 State 数组作为 compute 时，实际读取才取得它们的最新完成值。
sideEffect 接收 compute 解出的完成值：函数 compute 的结果固定，直接 State／State 数组持续交付最新值；异步输入完成前不传入未完成参数。显式 compute: undefined 仍算有 compute；返回 State 的独立跟随不受此追踪选择影响。

```ts
const count = createState(3)
const local = createState(undefined, { compute: () => val(count) })
val(local) // undefined，第一项的值在构造时覆盖 compute 的结果。

const counter = createState(previous => previous + 1, {
  compute: () => val(count),
})
val(counter) // 4，首次读取执行 sideEffect。
val(counter) // 4，依赖未变化时复用结果。
```

完整时序、依赖关系和当前实现差异见 [compute 与 sideEffect 契约](../createState/SPEC.md#compute-与-sideeffect)。
compute 的一次性依赖收集与 sideEffect 首次读取执行已接通，已知映射差异由 State SPEC 记录。

`createState(1)` 返回一个 State 实例。接受 Source 的入口直接传 `count`，同步取值用 `val(count)`。需要零参数读取函数时传 `count.accessor`。取得该属性不会执行待办，接收方调用函数时才读取当前值并参与依赖追踪。首次异步等待由原生 NotReady 表达，`slice(count)` 返回本次切片的 Promise。State 同时具有 then 协议，原生异步 signal 的计算直接返回 count 时会读取完成值。需要在原生 signal 的完成值中保存 State 实例，用 `{ count }` 保存身份，替换时同样交付含新节点的对象。

| API                           | 用法                                 | 契约行为                                                                                          |
| ----------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `state(input)` | `const node = state(props.label)` | 取得来源节点。再次调用 `state(node)` 返回同一节点；函数第一参数表示按需计算。 |
| `withDefault(input, fallback)` | `withDefault(props.label, '帮助说明')` | 普通值直接选取，Promise 完成后选取。State 持续跟随来源及选中的默认值。 |
| `state(input, { defaultValue })` | `state(props.label, { defaultValue: '帮助说明' })` | 创建带默认值的独立节点，完成值为 null／undefined 时回退；来源更新持续传入，写入不回写来源。函数默认值只在选中时执行。 |
| `createState(value)`          | `createState(1)`                     | 创建 `State<number>`                                                                              |
| `createState<T>()`            | `createState<number>()`              | 初始值为 `undefined`，返回 `State<number \| undefined>`                                           |
| `createState(() => value)`    | `createState(() => expensiveInit())` | 初次读取时执行 tracked sideEffect 函数，依赖变化只登记重算，无人读取不执行                      |
| `state.set(value)`            | `count.set(3)`                       | 立即写 current，清旧 pending 与 queue，返回 State；set 成立时推送未求值 getter                                           |
| `state.set(previous => next)` | `count.set(n => n + 1)`              | 登记相对更新，消费时按顺序执行回调并传入上一步的完成值                                           |
| `val(input)`                 | `val(count)`                         | State 推进本次读取并交付完成前缀，首次 pending 无值抛原生 NotReady |
| `val(input, fallback)`       | `val(count, 0)`                      | 最终结果为 `null` 或 `undefined` 时使用 fallback；fallback 可以是函数                             |
| `count.accessor` | `const read = count.accessor` | 同一实例提供稳定的读取函数，调用 `read()` 时读取最新值。 |
| `set(source, next)` | `price = set(price, n => n + 1)` | 返回更新后的来源。State 沿用节点身份，普通值接回替换结果，异步相对更新等旧值。 |
| `source(input, mapper)` | `source(price, n => n * 2)` | 普通值直接计算，State 按需持续映射，Promise 在完成后映射。 |
| `slice(source)` | `const first = slice(count)` | 总是交付 Promise。State 的待办在调用时固定，首次 await 或调用切片的 then、catch、finally 才消费。 |
| `state._read()`                | `count._read()`                       | 内部读取接口，业务通过 `val(count)` 读取完成值                                  |

## 订阅读取能力

公开 State 代理提供已绑定的 `set`。例如 Checkbox 交付布尔值并忽略回调结果，可写 `onChange={checked.set}`。需要把输入转为数值时，写 `onInput={text => count.set(Number(text))}`。原始 StateCore 仍通过实例调用 `set`。

subscribe 只接收本地 set 成立时的读端。上游变化、内部待办登记或 Promise 完成不会额外调用它；需要跟随完成值的副作用使用 createEffect。内部待办通知与原生响应式进展由 Core 分别管理，职责见 [State SPEC](../createState/SPEC.md#显式订阅与响应式发布)。

State.subscribe 是 State 的核心通知能力：set 成立时同步推送尚未坍缩的读取函数，让订阅方决定是否读取。接到回调不等于 read；只保存 getter 而不调用它，不运行 sideEffect 函数或 updater。通知载荷是 State 的读取入口，例如 `() => val(input)`；多个订阅方调用它时共同经过队列消费，共享同一更新项的一次执行与结果。不能将原始 initializer 或 updater 交给各订阅者分别执行。getter 只在实际调用时 read 并接管当时范围，不是通知时的 slice，不要求每次通知的 getter 具有相同身份。更新函数仍只归 queue 拥有，不能作为订阅载荷让通知设施代为执行。显式订阅通知、Solid UI 的 queue signal 与原生依赖收集是三个职责：前者交出读取能力，queue signal 使 UI 读取者失效，原生机制负责实际 read 的依赖收集与清理。它们不因名字相近而合成另一套依赖图。本轮目标是在 State 核心直接持有纯订阅对象并实现该合同，优先复用 FNKit EventEmitter 与 Subscription，不保存第二份业务值；纯订阅接入已实现，FNKit 无需为本次接入修改。

例如订阅回调只把收到的 getter 保存到变量，再执行 `node.set(n => n + 1)`，通知已经发生但 updater 调用数仍为0；业务随后调用保存的 getter，才消费这项更新。是否注册即推送不在这里套用 FNKit 默认值，不能用它替换 State 的 set 通知合同。

本轮目标是 State 内部直接持有 FNKit EventEmitter 作为只管订阅的对象，返回既有 Subscription；它不存第二业务值，也不调用 getter。createSubscribable 的 result／thenable 协议不直接适合此责任，无需把它的 set 合并进 State.set。

业务 set updater 应是纯函数，这是调用方与 State 的君子协定，不增加纯净性检测。每次登记的 updater 只执行0次或1次：未被读取接管就被覆盖可丢弃为0次；执行后的返回值、Promise 或原始业务错误由该项共享，不因等待恢复或多个 slice 重跑。相同函数 set 两次是两项，可各执行一次。tracked sideEffect 计算另循原生语义：首次读取才执行，依赖失效无人读不算；遇原生 NotReady 挂起后，依赖就绪允许原生重新求值。不能把业务 updater 包进这种自动计算而借机重跑，也不以改任务编号伪装业务 body 重试。测试计数观察这些行为，不检测纯净性。

## 创建关联状态或独立状态

需要持续展示关联结果时，用 state 表达来源计算；需要可独立控制的状态时，优先提前取得当前值，再用 createState 建立受控根节点。

```ts
const count = createState(1)

// 在计算中读取 count，建立依赖。
const linked = state(() => val(count) * 2)

// 先取得当前值，新 State 的创建过程不再读取 count。
const initial = val(count)
const independent = createState(initial * 2)
```

两者初始值都是 2。以后 count 改为 3，Solid 提交更新后，linked 变为 6，independent 仍为 2。independent 可以通过自己的 `.set()` 独立修改。

独立状态从创建时就没有建立对 count 的计算依赖，不需要先联动再断开。即使写成 `createState(() => initial * 2)`，计算读取的也只是已取得的值，不会因此关联 count；依赖来自计算中对响应式来源的读取，而不是函数包装本身。

这里的“先读取”是指在新 State 的计算函数之外读取。如果 `const initial = val(count)` 位于另一个响应式计算中，它仍会建立那个外层计算对 count 的依赖，外层重算也可能重新创建 independent；不能把“写在 createState 外面”等同于“处于所有追踪范围之外”。

也可以通过 Foundation 的 `untrack` 接入显式禁止这次读取收集依赖，作为逃生写法：

```ts
import { untrack } from '@/foundation/reactivity'

const independent = createState(untrack(() => val(count) * 2))
```

`untrack` 先执行函数，createState 收到的是它返回的值。它在当前读取时就不建立依赖，不需要创建后再解除关联。这里的函数传给 untrack，没有作为 State 的计算函数保留下来。

这段实现虽然短，但独立关系要通过理解 untrack 才能看清，因此优先使用前面的提前取值写法；untrack 只作为确有需要时的逃生口。它只控制依赖收集，异步等待和错误仍遵循 Solid 的机制。

## raw Solid 来源与本地覆盖

raw Solid 闭包支持按实际读取追踪与按需重算。已知窄限制是：首次读已建追踪，raw 随后失效但无人读，此时 State 本地绝对覆盖；若来源尚未实际重读以重建追踪，raw 再变可能仍保留本地值。不能保证这次变更覆盖本地，也不能承诺任意 val 都会重建来源追踪。普通 raw 懒计算、动态分支和 State 直属订阅继续支持。

这是用户接受的窄互操作边界，对应测试已显式记为 TODO，不计作通过。细节和原生证据见[唯一 Plan 的 raw 来源边界](../../../docs/plans/261122_State等待完成值并兼容Promise协议.md#raw-solid-闭包的窄互操作边界)。业务不承担补偿，也不增加新的读取或互操作 API。

## 函数作为数据

函数作为数据时，通过外层函数区分初始化／更新操作与函数值：

```ts
const handler = state(() => onClick)

// 需要由调用方主动替换函数时，建立受控节点。
const controlledHandler = createState(() => onClick)
controlledHandler.set(() => anotherOnClick)
```

`val(fn)` 保留普通函数，不调用它。对象状态的通知来自 `.set()`，直接修改对象内部字段不会自动触发这套 State 的通知。

## 安装插件

可选插件及各自的用途见 [State 插件目录](../createState/plugins/README.md)。例如，需要上一次生效值时，可通过 `createState(value, { plugin: [stateHistoryStack] })` 安装[历史记录插件](../createState/plugins/stateHistoryStack/README.md)，再从 `state.prev` 读取。

插件把属性和方法安装到原 State 上，`set()` 仍返回同一个 State。

用 `defineStatePlugin({ defaults, controller, exec })` 创建可直接安装的默认插件对象。`plugin.withConfig(overrides)` 浅合并当前配置并返回新的插件对象。新插件的 `controller` 由新配置创建，`plugin.plugin` 指向当前插件自身，配置结果可以直接解构为 `{ plugin, controller }`。

安装时，`createState` 调用 `plugin.exec(context)`。定义中的 `exec(context, config)` 取得该插件的配置和所属 State，每次安装返回一个普通成员对象。属性、方法和 getter 都应定义为该对象的自有成员。插件成员名应彼此不同，并避开基础 State 成员。

插件定义没有声明 State 值类型时，`exec` 须适用于各类 State。只用于某种值的插件可以声明 `StatePluginContext<T>`，安装时会检查值类型。`createState` 会推导确定会安装的插件成员。按条件选一个插件时，只有各候选都有的成员可以直接读取；分支各自的成员需先缩窄。

希望 State 的值覆盖多种类型时，可声明来源的返回类型，让 `createState` 同时推导值和插件成员。例如 `createState((): number | string => 1, { plugin: [stateHistoryStack] })` 的 `prev` 类型是 `number | string | undefined`。

`trackChanges(initial, reduce)` 用前值、当前值与上次结果计算下一份响应式结果。观察从插件安装开始，所属作用域释放后停止。

# 转换与映射

| API | 用法 | 行为 |
| --- | --- | --- |
| `state(input)` | `state(count)` | 原样返回已有 State，其他来源转换为 State。 |
| `state(compute, sideEffect)` | `state(count, n => n * 2)` | 先将来源转换为 State，再交给 createState 的 compute／sideEffect；来源保持惰性和缓存。 |
| 计算返回 State | `state(() => states[val(selected)])` | 继续跟随返回节点的当前值。 |
| `snapshot(tree)` | `snapshot({ count, values: [count] })` | 递归读取树中的 State，取得当前快照。 |

业务只想给来源补上默认值时，优先用 `withDefault(input, fallback)` 表达该意图。需要持续跟随闭包内的多个依赖时可以显式构造 State。只需操作已有来源时，可直接使用[五个 Source 工具](../../../docs/guide/保持无知.md)。

`state(fn)` 接入计算来源。需要交付函数数据时使用 `state(() => handler)`，返回的 handler 保持为数据。多来源的只读计算同样使用 state 的函数形式。

```ts
const count = createState(1)
const doubled = state(count, value => value * 2)
const label = state(doubled, value => String(value))
createEffect(label, value => console.log(value))
```

从 State 派生时，在计算函数实际执行时读取并追踪依赖。依赖没有变化时，重复读取复用同一份结果。上游接受写入后会使派生失效，完成值的相等判断仍可为消费者动作去重。派生 State 属于创建时的响应式作用域。

多个来源共同决定一个需要复用的结果时，在同一个计算函数里读取它们。价格或数量更新后，下次读取总价会重新计算。

```ts
const price = createState(10)
const quantity = createState(2)
const total = state(() => val(price) * val(quantity))
```

# 同步当前值与完整异步结果

State 的 current 表示已完成值，并与原生读端共同交付，不设未完成的 undefined 占位。普通值初始化或普通值 set 直接写 current，普通 set 同时清除旧 pending 和 queue。直接写入 Promise 时，等待期间 `val` 仍可取得此前步骤的同步前缀。请求成功时交付独立的新值，此前未读步骤可以跳过。请求之后追加的函数留到读取时使用这个新值。读取阶段的函数在实际读取时运行，autoTrackRunner 记录实际读取的 State 并同步登记失效，原生 signal 由 Solid 追踪；两者变化都不直接运行业务。Promise 初始化按需接入初始异步来源，不表示创建时已执行或发布。

```mermaid
flowchart LR
    N[State current pending queue] --> R[read 接管当时待办]
    R --> V[val 同步 current]
    N -->|slice 固定当时的工作| S[切片]
    S -->|首次消费| W[完整结果]
    Q[queue signal 变化] -->|使真实消费者失效| R
```

read 读取 queue signal 参与响应式。有效 pending 完成后交由原生 async value 更新并发布；通知不执行尚未被读取接管的新函数。显式 State.subscribe 推送未求值 getter，与 UI queue signal 和原生依赖追踪分开；本轮按合同重组生产实现。

```ts
const request = Promise.withResolvers<number>()
const node = createState(request.promise)
const selected = slice(node) // 固定此请求，稍后可消费
node.set(7)
request.resolve(3)
await selected // 3
val(node) // 7，旧请求不能回写
```

切片可直接 await。消费时等待选中的全部步骤，即使 State 已有同步完成值，也要等已选请求交付。后来写入的普通值优先，旧切片仍可等待并交付原结果。真实错误保持传播，slice 以原始原因拒绝，不能用完成前缀吞掉真实错误。裸 val(Promise) 的等待和错误协议保持；`val(createState(request.promise), 0)` 首次 pending 时传播原生 NotReady，完成 null／undefined 后才返回0。`state(input, { defaultValue })` 同样对完成值判断默认值。

## 读取范围与成功步骤共享

```ts
const count = createState(1)
let calls = 0
count.set(n => { calls++; return n + 1 })
const first = slice(count) // 固定 1 和这次 +1，calls 仍为 0
count.set(7)
val(count)                 // 7，calls 仍为 0
await first                // 2，calls 变为 1
await first                // 2，calls 仍为 1
```

```ts
const request = Promise.withResolvers<number>()
const node = createState(1)
let laterCalls = 0
node.set(n => n + 1)
node.set(() => request.promise)
node.set(n => n + 1)
val(node) // 2，本次读取推进到等待处
const first = slice(node)
node.set(n => { laterCalls++; return n + 100 })
request.resolve(10)
await first // 11，恢复只续本次已接管范围
laterCalls // 0，新增函数尚无人读取
val(node) // 111，这次读取才接管新增函数
laterCalls // 1
```

若追加 +100 后、Promise 完成前已有 `const second = slice(node)`，second 已包含新增函数。等待 first 得到 11，等待 second 得到 111，+100 只算一次。每次 read 的范围固定，早切片不混新项；编号仅表达归属，不是必须的内部字段。

成功前缀、成功回调和结果对象共享，后续 val 与 slice 不重算已完成步骤。后继 updater 使用 pending 真正完成的值，不能先用旧 current 运算。示例用函数返回 Promise，必须依次消费其前项。若直接调用 `set(request.promise)`，请求结果可以独立替换此前内容。

绝对覆盖后，旧切片仍可被消费。例如旧切片保留了 Promise10 和其后的 +1，此时调用 `set(7)`，等待旧切片仍得到 11，当前值仍是 7。

## 派生来源的完整切片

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

## 原生异步默认行为

已经存在的 Promise 由原生 async 设施观察，读前完成的可见性沿用原生调度；不人为要求首次 read 前禁止观察，也不新增 Promise 包装改变时间语义。首次等待、恢复与业务错误通过同一原生读取端交接，不增加第二 read API 或 StateView。

`a=createState(promise); b=createState(() => val(a)*2); val(b)` 首次读取未就绪来源时传播原生 NotReady，交由 Loading；完成 undefined 才正常返回 undefined。完成值类型保持 T，不以 pending 推导 NaN 或要求业务处理额外 undefined。

普通计算函数、默认值、equals和 owner继续保留；StateSolidjsOptions 现只提供 name、equals、ownedWrite，State.loadingValue／unobserved 已撤销，插件原生 Signal 的同名能力不受影响。需要完整结果时业务显式使用 slice；读取链真实错误保留。

## State 内部切片与外部 slice

`slice(node)` 固定当时已有的值、步骤及已知来源，后续写入不改变它的范围。`await`、`then`、`catch` 或 `finally` 首次消费时才推进尚未执行的步骤。多次等待共享结果。`node.then(...)` 会在调用时同时选定和消费切片。[State 切片契约](../createState/SPEC.md#state-的内部切片入口)

### then 调用与标准 JavaScript 时序

State<T> 自身是原生 async thenable，兼容 PromiseLike<T>；直接调用 node.then(...) 时委托 node._slice() 切片，随后按标准 Promise 执行回调。await node、Promise.resolve(node) 和标准 Promise 的 resolve 回调会按 JavaScript 的 thenable 调度调用 then；来源在 then 真正执行时固定。代码写出 Promise.resolve(node) 的瞬间，不能据此认定 State 的 then 已经运行。

```ts
const count = createState(1)
const settled = Promise.resolve(count)
await settled // 1

count.set(2)
flush()
await settled // 仍为 1
await count // 新的 then 调用读取 2
```

已经结算的 Promise 保持该次结果。再次调用 `slice(node)` 或 `node.then(...)` 会选定新的当前来源。调用旧切片的 `then` 继续消费原先选定的范围。切片等待独立于等待方的短期作用域，等待方退出不会取消已开始的标准 Promise；来源节点继续遵循自身的生命周期。

### 对象字段保留来源身份

通过 Promise 传递节点身份时，用对象字段显式表达，再由普通计算函数取回该节点。Promise 交付稳定对象，state 继续跟随返回的来源。

```ts
const count = createState(1)
const packet = Promise.resolve({ count })
const source = state(packet)
const followed = state(() => val(source).count)
await followed // 1

count.set(2)
flush()
await followed // 2
const delivered = await packet
delivered.count === count // true
```

原生 Solid 2 的 createSignal 计算直接返回 State 时也会按 thenable 协议取得完成值。需要保存节点实例时交付 `{ count }`，再从对象字段取得该实例。

```ts
const request = Promise.resolve(3)
const direct = state(request) // State<number>
const record = state({ promise: request }) // State<{ promise: Promise<number> }>
const result = await record
result.promise === request // true
```

来源展开只沿当前值外层的 State 与 Promise 包装继续读取，普通对象和数组的字段保持业务值，不深度遍历或复制。

```mermaid
flowchart LR
    S[State 当前节点] -->|val 或 accessor 读取| V[当前值的同步读取]
    S -->|slice| Q[切片固定的范围]
    Q -->|首次 await 或 then| W[Promise 完成值]
    N[后续写入的当前值与待办] --> V
    O[含 Promise 或 State 字段的对象] -->|保留属性引用| W
```

# 响应式动作与清理

| API                             | 用法                                                                | 契约行为                                            |
| ------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------- |
| `createEffect(source, action)`  | `createEffect(count, n => update(n))`                               | 自动读取单个来源，再执行动作                        |
| `createEffect(sources, action)` | `createEffect([price, quantity], ([p, q]) => update(p, q))`         | 自动读取每项来源，保留位置关系                      |
| `createEffect(compute, action)` | `createEffect(() => val(count) * 2, n => update(n))`                | 第一阶段计算并跟踪依赖，第二阶段执行动作            |
| 异步计算形式                    | `createEffect(() => loadItem(val(selectedId)), item => show(item))` | 计算函数直接交给 Solid，可进入原生异步计算路径      |
| 动作返回清理函数                | `createEffect(source, value => subscribe(value))`                   | subscribe 若返回清理函数，由 Solid 管理本轮资源释放 |
| `onCleanup(cleanup)`            | `onCleanup(() => connection.close())`                               | 在当前响应式作用域登记清理                          |

Effect 使用优先级：单来源 → 多来源数组 → 计算函数。不要为了形式上采用单来源而制造无意义的派生状态。

第一阶段读取和跟踪依赖，第二阶段执行动作；动作中的读取不隐式增加依赖。动作返回的清理函数由 Solid 生命周期管理。

# 当前交接限制与代码入口

当前异步等待的已知限制与验证结果由 [State SPEC](../createState/SPEC.md#选项与已知边界) 维护。
StateSolidjsOptions 提供 name、equals、ownedWrite。

阅读从 [State 实例](../createState/core.ts) 开始，再按需要进入 [TodoStepsManager 执行进度](../createState/state-steps.ts)。完整职责和失败影响见 [SPEC](../createState/SPEC.md#接手阅读的入口)。

# 辅助与内部能力

| API                            | 入口与用法                                                   | 当前状态                                      |
| ------------------------------ | ------------------------------------------------------------ | --------------------------------------------- |
| `isState(value)`               | 包根／Foundation                                             | 判断可写 State                                |
| `createMemo`                   | `@/foundation/reactivity`：`createMemo(() => computation())` | 内部导出，供基础设施使用 |
| `createRenderEffect`           | Foundation 内部入口，参数形式与 createEffect 相同            | DOM 提交使用，未由包根公开                    |

| 类型                     | 表达什么                                            |
| ------------------------ | --------------------------------------------------- |
| `State<T>`               | 可写状态                                            |
| `Source<T>`              | 普通值或来源；Source<number> 可接收 Promise<number> |
| `MayArraySource<T>`      | 单值或列表来源，列表中的项目也可以独立为来源        |
| `Val<S>`                 | 对实际输入 S 递归解包后的读取类型                   |
| `Snapshot<T>`            | 树形快照结果类型，从 Capabilities 导出                     |

# 源码依据

- [core.ts](../createState/core.ts)：创建可写节点并接入队列的读写能力。
- [tools/state.ts](../createState/tools/state.ts)：统一来源转换、映射与默认值，保留无加工的已有节点身份。
- [tools/with-default.ts](../createState/tools/with-default.ts)：补默认值的语义快捷入口。
- [val.ts](../createState/tools/val.ts) 与 [slice.ts](../createState/tools/slice.ts) 分别负责读取当前完成值与取得当次异步结果。
- [source.ts](../createState/source.ts)：来源类型。
- [promise-like.ts](../createState/promise-like.ts)：Promise 输入的识别与原生读取。
- 旧 `async/slice.ts` 退出，不保留独立实现或兼容再导出；then 方法归 State 自身。
- [createEffect.ts](../createEffect.ts)：两阶段动作与生命周期。
- [tools/index.ts](../createState/tools/index.ts)：State 领域工具的汇总出口。
- [snapshots.ts](../../capabilities/snapshots.ts)：树形快照。
- [index.ts](../../index.ts)：包根公开出口。

## 组件树上下文

UIKit 的 `createContext`、`useContext` 与 `Context` 类型直接使用 Solid 2 契约。Context 自身就是提供组件：

```tsx
interface Item {
  name: string
}
const CurrentItem = createContext<Item>()

function ItemPanel(props: { item: Item }) {
  return (
    <CurrentItem value={props.item}>
      <Details />
    </CurrentItem>
  )
}

// 在后代组件中读取最近提供者。
function Details() {
  const currentItem = useContext(CurrentItem)
  return <span>{currentItem.name}</span>
}
```

未设置默认值的 Context 在缺少提供者时抛错。useContext 必须在组件或响应式作用域中读取；无 owner 时即使设置了默认值也抛错。undefined 表示缺少提供值；领域数据的可选结果仍使用 undefined，不主动引入 null。

### KitContext 的应用根

宿主 App 直接提供的节点就是根，没有额外内部 Root。每个应用实例创建自己的节点：

```tsx
import { KitContextRoot, type KitContextNode } from '@edsolater/uikit'

function App() {
  const rootNode: KitContextNode = { isRoot: true }
  return (
    <KitContextRoot value={rootNode}>
      <Content />
    </KitContextRoot>
  )
}
```

手工 KitContext 初始化时连接当前父级并提供具名节点。使用 `useKitContext({ target })` 或 `useKitContext({ payloadKey })` 读取数据。查找遇根停止，未命中返回 `undefined`。缺少手工根时沿用原生 Context 错误。无参 `useKitContext()` 则读取当前可见的最近 Kit 实例上下文，无需手工根。
