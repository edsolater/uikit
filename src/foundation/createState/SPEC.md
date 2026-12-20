# State 契约

State 通过原生 async value 向业务交付完成值，并通过标准 Promise 交付一次读取的完整结果。本文定义 State 的公开行为；状态与阶段边界见[唯一现役 Plan](../../../docs/plans/261122_State等待完成值并兼容Promise协议.md)。用法见 [State API 契约与示例](../docs/State%20API契约与示例.md)，因果说明见 [State 默认惰性设计](../docs/State默认惰性设计.md)。

## 主要用法

```tsx
import { Text } from '@/components'

const data = createState({ label: '帮助说明' })
const label = data.label // State<string>，取得节点不消费来源。
const Content = () => <Text>{data.label}</Text>
val(label) // '帮助说明'
```

同一字段节点身份稳定，父值替换后继续跟随。公开 State 包含值字段的节点类型；StateCore 是内部读写实现。字段入口只负责对外表达，不改变 Core 的队列、求值和通知算法。

缓存字段节点与父 State 共享创建作用域。首次访问字段的子作用域退出后，同一字段节点仍能被其他消费者复用并跟随父值更新。

## 函数值与直接调用

必填回调的 State 可以直接调用，保留参数检查和返回类型。可选回调先用 `val` 取得当前值，再做可选调用。即使没有回调，字段节点也存在，`node?.()` 只检查节点本身。

```ts
const form = createState<{ submit: (text: string) => number, cancel?: () => void }>({
  submit: text => text.length,
})
const submit = form.submit // 保存节点，不读来源。
submit('保存') // 2
form.set({ submit: () => 10 })
submit('保存') // 10，仍使用原节点。
val(form.cancel)?.() // 缺省时跳过。
```

每次调用读取最新完成值并执行一次，原样交付返回值，等待和异常交给调用方。通过父节点调用对象方法时，方法中的 `this` 是当前父值。把方法节点交给其他对象再调用，接收者由调用现场决定。

公开节点使用 FNKit 的 `createCallableProxy`，所有节点共用一个空函数取得调用能力。普通 State 和轻量字段各自保有独立实例。插件成员直接安装在对应实例上，覆盖后删除不会恢复原有自有成员。扩展属性应保持可配置。节点不支持冻结、密封或禁止扩展，禁写由节点的写入行为决定。

| 要判断或使用什么 | 写法 | 是否读取来源 |
| --- | --- | --- |
| State 身份 | `isState(node)` | 否 |
| 原生调用能力 | FNKit 的 `isCallable(node)` | 否。公开代理均可调用，即便完成值是数字 |
| 当前值是否为普通函数 | FNKit 的 `isFunction(node)` | 是。数字和带对象标记的可调用实体都返回假 |
| 取得当前函数，暂不调用 | `val(node)` | 是 |
| 把读取能力交给需要 accessor 的入口 | `node.accessor` | 取得时不读，执行读端时才读 |

构造、派生、写入和默认值选择先识别 State。传入函数值 State 时跟随来源，不把其中的回调作为计算函数、更新器或默认工厂执行。普通函数仍沿用各入口的参数约定。例如用 `createState(() => handler)` 交付函数数据，用 `node.set(() => nextHandler)` 替换它。组件用例见[回调作为 Source](../../components/tools/kit/docs/回调作为Source.md)。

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
公开 key 包括 name、equals、ownedWrite、plugin 及四个构造取值 key；Core 内部 onValueChange 不参与工厂判定。
key 按存在性判断，`{ name: undefined }` 仍是 options，`{}` 本身不构成 options。

例如 `createState(3, { count: 10 })` 的第二项是对象数据；
`createState(3, { equals: false })` 则表达 sideEffect 值 3 与选项。
`createState(3, value => value + 1, {})` 的第三项因位置明确而是 options。

工厂把识别结果整理为 compute、sideEffect 与 options 三个角色，再组装 Core 的对象入参。
Core 不承担参数个数或 options 痕迹的判断。参数识别仅由工厂负责。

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
`compute` 是最具体的输入表达。函数 compute 构造时执行一次；直接 State 或 State 数组是持续输入，声明时不消费，读取时取得最新完成值。

### 两者的独立职责

| 阶段 | compute | sideEffect |
| --- | --- | --- |
| 构造 | 函数执行一次并收集固定依赖；直接 State／State 数组接入变更通知，不消费业务值 | 普通值同步写入；函数登记待办 |
| 首次读取 | 函数复用构造结果；直接 State／State 数组取得最新完成值 | 执行函数待办；有 compute 时不追踪自身读取，无 compute 时收集自身依赖 |
| 读取前依赖变化 | 构造计算不重跑；已知依赖传递待办变化 | 更新当前待办，实际读取时才执行 |
| 已读取后依赖变化 | 已收集依赖用于安排 sideEffect | 登记下一次待办，实际读取时再执行 |
| 没有新待办时重复读取 | 复用结果 | 复用上次完成结果，函数不重跑 |

compute 提供 sideEffect 的输入并确定其依赖。函数 compute 构造时执行一次，后续沿用该完成值；直接 State／State 数组随读取消费当时的输入产物，数组各项属于同一次消费。依赖变化只登记 sideEffect 待办，不立刻执行。上游已有完成值时可先计算同步部分，完整产物仍接续上游未完成的请求；尚无完成值时传播原生 NotReady，不接收占位值。

存在 compute 时，只追踪 compute，sideEffect 的额外 State 或原生 signal 读取不成为依赖；它仍在读取时取得这些来源的当下值。没有 compute 时，sideEffect 首次读取才执行并追踪，动态分支随实际执行更新，退出的分支解除订阅。显式 compute: undefined 仍表示有 compute，构造别名按工厂现有规则归一。返回 State 的结果跟随独立保留，不重放已成功的来源函数。依赖通知只登记待办，不调用 sideEffect。

`val(node)` 和界面读取会推进待办，交付当前已经算出的值。`slice(node)` 只固定当时选中的工作。第一次 `await` 这个切片，或调用它的 `then`、`catch`、`finally`，才请求完整结果。传递切片、传播依赖变化和 `flush()` 都不会因此执行待办。

实际读取才激活业务计算；是否曾单独读取 State，不是依赖传播的开关。直接传入的 State／State 数组在构造时已经明确，可以接收并传递待办变化；函数 compute 在唯一一次构造执行中收集到的依赖同样如此。函数 sideEffect 的闭包依赖只能在实际执行后得知，不能为了建立连接而提前执行它。未消费函数已被本地覆盖时，也不为探查依赖而恢复它。

```ts
const input = createState(1)
const parent = state(input, s => s % 2)
const local = createState(parent)
local.set(9)
input.set(3)
flush()
// 尚未读取，parent 的转换执行次数仍为 0；更新已经传到 local。
val(local) // 1；这次读取才执行 parent 的转换。
```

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

有 compute 时，sideEffect 额外读取不会自行触发更新：

```ts
const input = createState(1)
const offset = createState(10)
const node = createState(previous => previous + val(offset), {
  compute: () => val(input),
})
val(node) // 11，只跟踪 compute 读取的 input。
offset.set(20)
flush()
val(node) // 11，额外读取的 offset 不触发重新执行。
input.set(2)
flush()
val(node) // 21，input 触发 sideEffect，仍用构造结果 1 加当前 offset。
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

### 依赖通知职责

已知依赖直接传递待办及产物的引用，不为通知而读取上游值。闭包依赖在实际执行后登记；之后同样只传播变化，不在通知时计算。读取负责消费这些引用，同一步骤的成功结果供上下游和其他读取者共享。原生 signal 与 NotReady 继续交给 Solid，State 不复制原生依赖图。本文约束对外行为，不规定内部执行器的组织方式。

## 对象字段节点

`state` 和 `createState` 共用字段节点与函数调用实现，Core 保持值、待办与通知职责。`data.field` 是持续跟随父值的 State；取得字段节点不读取父值、不运行业务，同一字段保留节点身份。嵌套字段和数组索引、length 使用同一规则，调用 `val` 或消费切片时才计算字段值。

普通 State 的父值或中间字段完成为 `undefined` 或 `null` 时，继续读取已声明的字段得到 `undefined`。例如 `config.header.title` 始终是同一个字段节点，配置补齐后会读到标题，配置清空后又读到 `undefined`。若父节点还在等待首次完成，字段仍沿用原生等待；已失败的来源继续传播原错误。

`undefinedState` 为永久缺值的来源提供快速路径。它的普通字段和数组下标直接返回自身，整条路径都无需创建子节点，`undefinedState.items[0].title === undefinedState`。读取和等待都完成为 `undefined`。在根节点或任意普通字段链上调用 `set` 都立即抛出 `TypeError`。通过 `createState` 创建的可写节点在缺值时仍保留自己的身份和后续更新。

每个父节点用 Map 缓存已访问的字符串字段及数组下标，重复取同一路径会复用同一字段 State。公开代理首次被读取时，才在共享的 WeakMap 中登记自身与 Core，首次登记才创建该表。`val` 通过登记的 Core 读取时，getter 和读方法仍以公开代理为接收者。父节点的字段缓存、订阅及活跃作用域仍会持有所需节点。没有外部引用时，无所属作用域的节点可被回收；有所属作用域的节点在该作用域退出后也可被回收。

State 真实成员及插件成员优先于值字段；未知 Symbol 不创建字段节点。字段节点的 set 将更新转交父节点，复制该层对象或数组后替换属性。嵌套写入逐层转交，读取父节点或字段节点均可消费这次更新；相对函数保持惰性。复制保留旧对象及既有切片，未修改的相邻字段保持身份。本轮不提供字段枚举。

属性联动仅提供给对象和数组。`items[0]` 是索引对应的 State，`items.length` 是长度 State；对象条目可继续使用 `items[0].label`。这些节点在读取时收集依赖，父数组通过 set 替换后，既有节点继续跟随对应索引和长度。直接修改原数组不会触发 State 写入通知。

字符串等原始值不提供属性联动。字符串长度使用 `val(text).length`，不使用 `text.length`，也不为 JavaScript 临时包装对象建立 State。字段值即使是字符串或数字，字段本身仍是 State，例如 `data.label` 可直接传给组件或参与字符串转换。

## 接手阅读的入口

[createState()](./tools/createState.ts) 构建新的 [State 实例](./core.ts)。[isState()](./core.ts) 识别实例，[state()](./tools/state.ts) 取得来源对应的实例。构建入口区分函数 compute 的一次构造结果与直接 State／State 数组的持续输入，实例负责写入与读取。接受 Source 的入口直接接收实例，接受 accessor 的入口使用实例的稳定读取函数 `.accessor`。写入登记更新，读取时 State 实例固定本次范围。只有当前范围可以发布完成值。同步读取得到已完成的前缀，切片等待本次范围的最终结果。

- 单项工作与接管公约见 [state-steps.ts 的 TodoStep、TodoStepsManager 定义](./state-steps.ts)。该领域负责接管登记列表、续接规则与当次工作的执行。
- 已知 State 输入在构造时接入通知，闭包依赖在真实执行后记录；变化只登记工作。compute 与 sideEffect 只追踪其中一种来源，返回 State 的跟随独立保留；原生异步与 signal 仍由 Solid 接入。
- 读取返回的 State 时，TodoStepsManager 只取得本次结果的读取函数。组件通过 `val` 读取状态值，由组件层决定属性如何合并。
- [val.ts](./tools/val.ts) 读取当前完成值，[slice.ts](./tools/slice.ts) 交付当次结果的 Promise。遇到 State 分别委托 `_read` 与 `_slice`。

构建入口统一 compute 的调用形式并安装插件。Core 持有完成值、待办列表和当前工作。autoTrackRunner 管理来源依赖和失效登记。TodoStepsManager 执行一次读取消费的步骤。

dispatch 是 set 接收的原始值或更新函数；需要登记工作时，内部将它包装为 TodoStep 单步记录。同步值可以直接覆盖当前值，不要求所有 dispatch 都排队。todoSteps 数组保存尚未被读取接管的单步记录，不按“是否执行”分类。TodoStepsManager 表示一次读取已经接管的工作，包含执行进度、结果以及可能仍在等待的步骤；已接管不等于已执行完。TodoStepsManager 只管理此次接管的一批工作，后续登记不进入旧 manager 或其已交出的 slice。创建 manager 不执行业务计算。

Core 的 `#todoSteps` 与原生 Signal 共用待办数组。有新待办时，Core 一次取走这些步骤，交给 TodoStepsManager。列表为空时沿用已有工作。管理器从绝对更新重新开始，从相对更新接续前次工作。取走步骤时不执行业务计算。

构造计算通过 `_getCompletionReader` 登记依赖并取得本次选定的读端。来源执行器通过 `_onTodoStepsChanged` 监听新待办。业务通过 val、slice 和 subscribe 读取或订阅 State。[Core 实现](./core.ts)

_getCompletionReader 读端保留原生等待与错误，供内部续接同一份完整工作。它不改变 val 的含义：即使在派生函数内，val 也交付同步完成部分；完整等待由本次产物续接，不能通过强迫 val 等待来代替。

内部 State 通知直接传播待办变化，不先读取上游值。来源函数只有在实际消费时执行并更新动态依赖；成功返回 State 后由结果读取继续跟随，异步返回也一样。函数 compute 构造只执行一次；直接 State／State 数组在读取时取最新值。两者依赖变化只安排 sideEffect。通知与计算分开，才能在同步写入顺序成立的同时保持未读不算。

来源和相对更新使用同一种步骤协议。通知只登记工作，读取时才推进；工具层的映射先转换成普通 sideEffect。
尚无完成值以内部 `unsettled` Symbol 表示，完成为 `undefined` 是有效结果。
current 直接保存完成值。CompletedResult 是供步骤和依赖复用判断使用的稳定产物记录，按需建立，不承担未就绪判断。

## 选项与已知边界

StateSolidjsOptions 提供 name、equals、ownedWrite。State.unobserved 与 State.loadingValue 已撤销，
插件直接使用的原生 Signal.loadingValue 不受影响。

已有完成值时，val 继续交付可完成前缀，slice 等待本次选定的全部工作。
`isPending(node.accessor)` 随请求进入等待和完成，即使界面显示的值始终相同。
首次读取尚无完成值时抛出原生 NotReady，由 Loading 接管。

业务通过 `createState` 声明上游状态。下游本地写入可以覆盖未读待办；上游 State 再次更新时，下游在下次读取时重新求值。

运行验证证据见以下日志，未支持的行为仍按已知边界记录。
[单测](../../../agents/run/state-input-direct-private/hash-final-unit.log)、[浏览器](../../../agents/run/state-input-direct-private/hash-final-browser.log)、[类型检查](../../../agents/run/state-input-direct-private/hash-final-type-check.log)与[性能场景行为检查](../../../agents/run/state-input-direct-private/hash-final-performance-verify.log)保留本轮证据。

## 核心合同与边际限制

核心目的是提供可预测的惰性状态与原生异步接入，以下行为共同约束实现：

- 未读取就不执行业务，set 与 flush 不例外，已经建立依赖的链也不例外。
- 每项 updater 执行0次或1次；成功结果共享，重复读取和空 flush 复用同一对象。
- 写入按同步先后关系生效，上游更新不能在延迟传播时倒置本地后写的覆盖。
- val 交付同步完成前缀，slice 接管调用时完整工作及尚未 flush 的上游 Promise；旧切片保持所选范围。
- 函数 compute 构造一次，其依赖只安排 sideEffect；直接 State／State 数组按需读取最新输入。sideEffect 读取时才执行。
- 动态分支退出旧来源；返回 State 的跟随包括异步恢复，不重跑已成功的来源函数。
- 保留实际项目使用的 NotReady／Loading、错误、显式通知与工厂、选项、插件和公开 API。

对象引用、执行次数和同步先后等是上述核心的验收表现，不要求特定私有结构。无实际消费证据的恶意循环等假想组合属于边际，只记录限制。新增同步回归不是边际，不能以简化之名删去其合同。

## 同步写入与已消费工作的复用

上游先更新、本地后覆盖，读取按实际写入顺序选中本地覆盖，不因延迟传播反过来替换它。读取已经消费的工作，随后没有新写入时，flush 不会重新执行业务或生成另一个结果对象。

```ts
const input = createState(1)
const local = state(input)
val(local)
input.set(2)
local.set(9)
val(local) // 9
```

Promise 写入同样即时属于新的输入。调用 `slice` 不要求先 flush；上游 set(Promise10) 后直接 slice 下游，切片必须等待并得到20。内部直接依赖通知服务于这些行为，不要求业务补齐调度或感知实现结构。

## 存值、等待与后续函数

State 需要分别承担完成值交付、未完成请求续接和未读更新登记。current、pending、queue 是当前实现中承载这些责任的名称，不规定三个物理容器或数量。queue signal 使读取者感知待办变化；实际读取固定当时范围并推进。首次等待交给原生 NotReady，不用 undefined 占位。

- 普通值初始化或普通值 set 直接写 current；普通 set 清除旧 pending 与 queue。
- `set(promise)` 登记一次独立赋值。等待期间，`val` 可以推进请求之前的步骤，取得此刻能完成的前缀。请求成功后用其结果替换此前内容，即使此前步骤从未被读过，也可直接跳过它们。请求之后追加的函数保留，消费时以请求结果为起点。后来直接写入的值优先，旧请求仍可交付给已选中它的切片。
- sideEffect 函数创建时不执行。无 compute 时才在实际读取中追踪自身依赖；有 compute 时不追踪额外读取，仍保留等待恢复和返回 State 的独立跟随。依赖变化只登记待办，无人读取不重算。
- 直接 State 输入和函数 compute 已收集的依赖在构造时接入变更通知；未单独读取也能传递待办。sideEffect 函数执行前，其闭包中的依赖尚未建立；首次读取前的本地覆盖不触发探查。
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

业务 set updater 应是纯函数，这是调用方与 State 的君子协定，不增加纯净性检测。每次登记的 updater 只执行0次或1次：未被读取接管就被覆盖可丢弃为0次；执行后的返回值、Promise 或原始业务错误由该项共享，不因等待恢复或多个 slice 重跑。相同函数 set 两次是两项，可各执行一次。tracked sideEffect 首次读取才执行，依赖变化无人读不算；原生 NotReady 恢复可能重试尚未成功的函数，但沿用该次执行已经读到的 State 产物，不改选后来写入的值。已成功的业务计算不重放；不能把 updater 包进自动重试来突破次数约束。测试观察业务调用次数，不检测纯净性。

## 同步读取与完整请求

val 和 accessor 读取交付当前完成值：存在完成值时返回同步前缀；首次 pending 尚无完成值时抛原生 NotReady，由 Loading 接管。真正完成 undefined 正常返回 undefined，null、false、0、空字符串同样保留。真实异常仍传播，slice 以原始原因拒绝，不添加 read 模式或 StateView。

`slice(node)` 固定当前步骤及已知上游工作的引用。第一次消费才执行其中尚未求值的函数，遇到 Promise 就等它完成，再继续切片内的后续步骤。已在运行的外部 Promise 照常推进。下游计算仍在等其他来源时，已完成的上游切片可以独立交付。并发和重复消费同一切片共享成功值或错误。`val(node)` 同步推进当前工作，返回已经完成的前缀。

### 读取波与共享产物

一次读取沿实际依赖消费同一串步骤，形成一轮读取波。上游更新时传递的是待办和产物的引用，不是提前求出的业务值；经过尚未读取的中间 State，也不因此停止已知依赖的传播。

每个 Step 的成功结果由各读取者共享。先读下游再读上游，或先读一个分支再读另一分支，都不重新执行同一项成功更新；对象结果也保持同一引用。不同的成立更新仍是不同工作，不能因中间值相同就跳过依赖传播。

val 在任何调用位置都消费同步完成部分。若 base 已完成为5、正在等待7，派生函数里的 val(base) 仍为5，可以先产生对象10；本次派生的完整产物同时续接等待，slice 最终得到对象14。重复同步读取复用对象10，完成后复用对象14，两次成功计算分别使用5和7。

闭包尚未执行时，不能预知其依赖；首次实际执行读到哪些 State，就接入哪些依赖并消费其产物。之后恢复同一项工作，沿用已经读取的引用。后来 set 替换当前步骤串，不改写旧工作已经读到的分支或 Promise；当前分支退出旧来源后，旧产物完成也不能重新接管当前节点。

State 当前内容、下游和已交出的 Promise 按实际使用持有产物。当前内容替换或完成后可以解除自身引用，不能清空仍被旧 slice 使用的结果。没有使用者持有时由垃圾回收释放；不规定 WeakSet、WeakMap、全局注册表或特定容器。

例如 1 → +1 → 函数返回 Promise10 → +1，第一次 val 得 current2，first slice 等待11。随后追加 +100 且不再读取，Promise 完成后 first 为11，+100调用为0；下一次 val 才执行并得到111。若追加后、完成前已取得第二个切片，等待两个切片分别得到 11 和 111。仅保存第二个切片时，+100 仍可留到真正消费它时执行。直接 `set(promise)` 的结果独立于旧步骤。若请求先成功，旧的 +1 可以跳过。

普通值立即替换 State 的当前内容；直接写入的 Promise 在成功时替换。两者都保留旧切片持有的工作。旧请求继续完成，但不能回写当前值：先 slice 待完成3、再 set(7)，旧 slice 最终3，当前仍7。函数追加没有绝对覆盖语义。

`state(input, s => s * 2)` 和实际执行中读取 input 的函数都遵守同一产物规则。若 input 原请求等待3，先切片，再 input.set(7)，旧转换切片得到6，当前节点读取为14；转换分别成功执行一次。`state(() => val(input))` 在已读过 input 并建立依赖时同样保留旧产物。从未执行的闭包直到消费才发现它读取的 State。

绝对覆盖替换当前内容；旧切片仍保有原来的尾部函数，消费该切片时会接着推进。例如旧请求接管 Promise10 后的 +1，再 set(7)，旧 slice 仍应得到11，当前节点仍为7。不能把“覆盖可丢弃0次”扩展为取消已交出请求的尾项。

## 连通的未完成 Promise 链

同步前缀不等于切片已经完成。切片固定的是调用时连通的未完成 Promise 请求引用及其后续计算，等待未来结果；不能把上游当下数字冻结成完整结果。

闭包派生按实际读取顺序核对输入。前项恢复后可以重算，发布仍使用后项旧值的中间结果。后项先恢复时，前项的等待仍会挡住这次重算，因为前项可能改变后项是否会被读取。例如计算 `val(a) + val(b)`，初值分别为 1 和 2，本次切片等待 10 和 20。若 a 先恢复，同步读取可先得到 12；若 b 先恢复，同步读取仍得到 3。两种顺序的切片都等到 30。条件分支退出后，切片只等待重算实际读取的来源。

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

公开 State 代理已将 `set` 绑定到所属实例。值回调交付的第一个参数就是待写值，且调用方忽略返回值时，可以直接传递 `count.set`。需要计算新值、转换参数或执行额外动作时，使用回调表达这些步骤。原始 StateCore 的实例方法仍需通过实例调用。

通知按服务对象分开：localDispatch 只由成立的本地 set 派发公开惰性读端；todoStepsChanged 表达待办登记变化，供内部依赖方安排工作，不表示完成值变化。Solid 的通知端负责响应式失效和有效异步进展。上游登记或 Promise 完成不会额外派发公开 subscribe，三条路径的触发顺序保持各自合同。

State.subscribe 是 State 的核心通知能力：set 成立时同步推送尚未坍缩的读取函数，让订阅方决定是否读取。接到回调不等于 read；只保存 getter 而不调用它，不运行 sideEffect 函数或 updater。通知载荷是 State 的读取入口，例如 `() => val(input)`；多个订阅方调用它时共同经过队列消费，共享同一更新项的一次执行与结果。不能将原始 sideEffect 或 updater 交给各订阅者分别执行。getter 只在实际调用时 read 并接管当时范围，不是通知时的 slice，不要求每次通知的 getter 具有相同身份。更新函数仍只归 queue 拥有，不能作为订阅载荷让通知设施代为执行。显式订阅通知、Solid UI 的 queue signal 与原生依赖收集是三个职责：前者交出读取能力，queue signal 使 UI 读取者失效，autoTrackRunner 记录实际读取的 State 并管理其依赖通知，原生 signal 的追踪与等待仍交给 Solid。它们不因名字相近而合成另一套依赖图。本轮目标是在 State 核心直接持有纯订阅对象并实现该合同，优先复用 FNKit EventEmitter 与 Subscription，不保存第二份业务值；纯订阅接入已实现，FNKit 无需为本次接入修改。

固定初值的 equals、有效值去重、插件 History 与 Effect 的实际动作继续按其原业务目的验收，不能把每次订阅 getter 通知当作完成值已经改变。

空闲时，普通值同值写入可被 equals 跳过，不派发通知；有待办或未完成工作时，同值普通写入仍覆盖这些工作。已交出的旧 slice 继续完成，不回写覆盖后的节点。equals: false 时，同值写入仍成立并通知。

FNKit createSubscribable 的 result 求值和 thenable 同化不能直接承载普通 getter 或 State；State 要保存 getter 数据、保留 queue 对更新函数的唯一执行权，具体适配须验证而非原样合并。原生 createReaction 的一次通知后须重新追踪，不代表 tracking 回调绝不会在变化时重跑；createEffect 直接运行用户计算会自动重算。具体接法均须验证不造成逻辑更新项重试。契约查证与实施边界见唯一 Plan。

# 来源与完成值

- 普通值是静态来源，State 是动态来源，Promise 提供一次异步结果。`source(input, mapper)` 对普通值当场映射、对 State 持续映射、对 Promise 在完成后映射。输入的函数和数组按数据传入。
- `set(source, next)` 返回更新后的来源。State 委托现有写入并保留身份。其余来源直接替换；相对更新只在需要旧值时等待。
- `slice(source)` 总是返回 Promise。对 State 在调用时选定本次工作，后来写入不改变该切片。五个入口的业务示例见[保持无知](../../../docs/guide/保持无知.md)。
- `state(input)` 表达取得、跟随来源与展示计算；返回完整 State，按只读方式使用是约定，不额外限制写入。转换具有幂等性：`const node = state(input)` 之后，`state(node) === node`，插件也随原节点保留。需要调用方主动建立并控制根节点时使用 `createState`。
- `state(input)` 包装普通输入时先保存来源。未进入响应式计算时，普通标量可直接读取。计算来源、切片、需要依赖追踪的读取和本地写入按需启动队列。取得子属性不会执行父节点的来源。
- `state(read, { writeThrough: true })` 适合来源会切换的场合。读取时调用 read 取得当前来源，写入时若取得 State 就写回该对象，否则由包装节点接管本地写入。可选的 `afterWrite` 在指令返回前执行，Kit 用它记录本层的显式覆盖。同值写入也会执行它，订阅只通知实际成立的写入。
- `state(input, { defaultValue })` 创建带默认值的独立节点，来源完成为 `null` 或 `undefined` 时选用默认值；`false`、`0` 和空字符串保留。来源与默认值的后续变化持续传入，写入该节点只改变自身。函数默认值在选中且实际读取时执行，未变化时复用结果。异步来源按来源协议完成后判断是否回退。空 options 与省略 options 一样保留已有 State 的身份。
- `withDefault(input, fallback)` 对普通值直接选择结果，对 Promise 在完成后选择。State 输入沿既有默认值机制创建独立派生节点，只有缺值分支会跟随默认工厂读取的依赖。
- `src(fn)` 为普通函数提供接受 Source 参数、返回计算 Source 的入口，原函数保持不变。预包装函数统一使用 `src` 前缀，调用处直接表达业务关系，见 [src 用法与简化示例](#src)。
- `check(source, checkerOrExpected)` 判断来源完成值，接受普通 checker 或按 Object.is 比较的期望值，见 [check 判断来源](#check)。
- `state(fn)` 登记计算来源，按需求值并跟随函数内的真实依赖。交付函数数据使用 `state(() => handler)`，实际完成值为 handler，不再执行它。`val(handler)` 仍直接保留普通函数值。
- State 之间通过 [auto-track-runner.ts](./auto-track-runner.ts) 的内部完成读端接续本次工作，供下游切片等待上游所选结果。State 依赖变化只登记工作，不在通知时消费业务。
- 由已有普通计算函数派生时，优先通过 [src](#src) 预包装后直接传来源。需要按条件选择来源等独立计算时仍用 `state(() => …)`，按实际读取追踪依赖；返回 State 或 Promise 时沿同一读取链跟随。
- state(input, sideEffect) 先复用或包装来源，再按需启动转换节点的计算。函数来源保持惰性缓存；这与 createState(functionCompute, sideEffect) 的构造一次不同。不提供 options.map；defaultValue 配置与 withDefault 仍保留。函数或异步来源需要独立缓存时，先建立一次 `base = state(input)`，再在计算函数中消费它。
- 从 State 继续派生时，mapper 在实际读取时执行。映射保留 mapper 交回的结果或 Promise 身份，再递归读取完成值。若 mapper 返回 U，派生节点类型为 `State<Val<U>>`，后继 mapper 接收完成值。Promise 兑现为 State 后继续跟随该视图的变化。完成值相等时沿用已有发布结果，消费者动作仍可去重。
- `val(input, defaultValue)` 递归取得完成值，只在结果为 `null` 或 `undefined` 时选用默认值。省略默认值则保留原值。函数默认值仅在选中时执行，其结果沿同一协议读取。

## check

`check(source, checkerOrExpected)` 判断来源的完成值，返回 `Source<boolean>`。第二参数是普通函数时，作为 checker 接收完成值；否则作为期望值，按 `Object.is(完成值, 期望值)` 比较。来源变化后，结果继续跟随；checker 实际读取的其他 State 也会形成依赖。类型守卫可直接作为 checker，但结果仍是布尔来源，不会把输入来源的完成值类型收窄。

### 用普通 checker 简化来源判断

```ts
import { and, is, isString, not } from '@edsolater/fnkit'
import { createState, check, state, val } from '@/foundation'

const value = createState<unknown>('正文')
```

以前需要包装计算并手动读取来源：

```ts
const isText = state(() => isString(val(value)))
```

现在直接交付来源和已有 checker：

```ts
const isText = check(value, isString)
val(isText) // true
value.set(3)
val(isText) // false
```

FNKit 的单参数 `is(expected)` 生成相同性 checker，可直接交给 `check`，也可与其他 checker 组合。

```ts
const isMissing = check(value, undefined)
const isMissingByChecker = check(value, is(undefined)) // 两种写法都合法。
const isNonEmptyText = check(value, and(isString, not(is(''))))

value.set(undefined)
val(isMissing) // true
val(isMissingByChecker) // true
value.set('')
val(isNonEmptyText) // false
value.set('内容')
val(isNonEmptyText) // true
```

FNKit 的 checker 与组合仍由 FNKit 负责。普通值可直接作为来源，checker 通常返回 boolean，也可返回 `Source<boolean>`，继续跟随它交回的条件 State 或等待 Promise。创建判断不立即执行 checker，惰性、缓存和等待复用 [src](#src) 的现有计算机制。

### 期望值按原样比较

值分支不转换类型、不深比较：`NaN` 与 `NaN` 相等，`+0` 与 `-0` 不同，对象只比较引用。只解包第一参数 source，第二参数即使是 State 或 Promise，也作为期望数据保留，不调用 `val` 解包。

```ts
val(check(NaN, NaN)) // true
val(check(0, -0)) // false
val(check(1, '1')) // false

const expected = { label: '正文' }
const current = createState(expected)
val(check(current, expected)) // true，比较完成值与同一个对象。
val(check(current, { label: '正文' })) // false，不是深比较。
val(check(current, createState(expected))) // false，期望数据是 State 容器，不是其值。
```

### 函数来源保留数据身份

函数也可以是待判断的普通值，作为 source 传入时不会被自动调用；checker 才是显式执行的判断动作：

```ts
const handler = () => '正文'
const isSameHandler = check(handler, is(handler))
val(isSameHandler) // true，比较函数引用，没有调用 handler。
```

## src

`src(fn)` 返回一个接受 Source 参数、返回计算 Source 的包装函数，不修改传入的函数对象。预包装函数统一使用 `src` 前缀，例如 `srcCalculateTotal`；普通值版本使用 `calculateTotal` 这类动作名，接受普通值并返回普通值。这个命名约定让扫读时就能区分两种输入与输出契约。Agent 使用或改写相关代码前先读本节，正式业务优先采用具名预包装，让调用处直接呈现业务关系。

### 保留普通函数，预包装 Source 参数入口

```ts
import { createState, src, state, val } from '@/foundation'

function calculateTotal(unitPrice: number, quantity: number) {
  return unitPrice * quantity
}

// src 前缀表示接受 Source 并返回 Source，普通版本保留值计算。
const srcCalculateTotal = src(calculateTotal)
const unitPrice = createState(12)
const quantity = createState(2)
```

以前需要调用方包装计算、逐项解包：

```ts
const total = state(() => calculateTotal(val(unitPrice), val(quantity)))
```

使用预包装函数后，调用处直接传来源：

```ts
const total = srcCalculateTotal(unitPrice, quantity)
const fixedQuantityTotal = srcCalculateTotal(unitPrice, 3) // State 与普通值可混合。

val(total) // 24
unitPrice.set(16)
val(total) // 32，读取时才重新计算。
val(fixedQuantityTotal) // 48
calculateTotal(16, 2) // 32，普通调用仍返回 number。
```

普通版本没有独立用途时，直接在包装处内联计算，不增加中转函数：

```ts
const srcCalculateTotal = src((unitPrice: number, quantity: number) => unitPrice * quantity)
```

临时使用也可以写 `src(calculateTotal)(unitPrice, quantity)`；正式代码优先使用 `srcCalculateTotal` 这类具名版本。结果作为 Source 可以直接参与下一层业务计算或交给 [Effect](../SPEC.md#响应式副作用)：

```ts
const srcApplyDiscount = src((total: number, rate: number) => total * rate)
const payable = srcApplyDiscount(total, 0.9)
val(payable) // 28.8；unitPrice 或 quantity 更新后，两级计算继续联动。
```

### 来源与计算边界

每个参数接受对应类型的普通值、State 或 Promise，保留原参数的位置、可选性和剩余参数；每次调用返回独立的 `Source<Val<原函数返回值>>`。普通值本身也是 Source，可以与 State、Promise 混合传入。普通函数类型的参数作为数据传给原函数，不会被 `src` 自动调用。

结果可整体作为 Source 传递。完成值确定为对象或数组时，也可以直接取得字段或索引的 Source。取得字段不会计算父结果，字段完成值按原有规则在消费时计算或等待。公开结果不承诺 `.set`、`.accessor` 等 State 专有接口。

```ts
const srcDescribePrice = src((price: number) => ({ text: `${price} 元` }))
const description = srcDescribePrice(unitPrice)
const text = description.text // Source<string>，可直接交给下游。
```

包装和调用都不立即执行业务函数。结果第一次被消费时才解包参数并计算；依赖未变时重复读取复用结果，依赖变化后在下次消费时重新计算。异步等待与结果 State 的跟随沿用现有 State 契约。

`src` 会先解包所有实参，再调用原函数。如果某个来源只有在条件成立时才能消费，应保留条件计算，避免把未选中的异步来源也提前读入：

```ts
const enabled = createState(false)
const details = createState(Promise.resolve('详情'))
const visibleDetails = state(() => val(enabled) ? val(details) : undefined)
// enabled 为 false 时不读取 details。
```

业务函数需要来源时直接传 State；先保存 `val(source)` 得到的是当时的完成值，该普通变量不会自动跟随原来源。

## State 的内部切片入口

外部 `slice(node)` 调用 `node._slice()` 选定当前工作。只保存、传递切片时不启动求值。消费切片时共享同一次完整读取；`node.then(...)` 在该方法被调用时选定并消费当次切片。业务同步读取仍使用 `val(node)`。

## Promise 协议与生命周期

State<T> 的 T 表达完成值，State.then 选定并立即消费切片。直接 then 在实际调用时读取；await 与 Promise.resolve 按 JavaScript thenable 调度调用 then，不承诺在 Promise.resolve 的调用行已读取。标准 Promise 结算后保持结果，不要求不同 slice 具有相同 Promise 身份。

普通对象和数组不遍历属性，`{ node }` 保留节点身份。等待方退出不取消已经交出的标准 Promise；State 的来源仍遵循创建 owner 的生命周期。来源持续跟随、默认值顺序沿用各自合同；输入依赖按角色收集：显式 compute 时用户 sideEffect 体不追踪，返回 State 的结果仍独立跟随，不以旧内部工作对象组织绑定未来实现。

## 原生追踪作用域

依赖追踪直接遵守原生 untrack／runWithOwner 的作用域；不再用自建收集器登记原生范围外的读取。Controller 本地 size=large 不应因这类误订阅而撤销。按追踪边界修复，不特判字段、writtenKeys 或比较结果。结构与状态数量服从正确行为，不是独立验收目的。

## State 与 Solid 的依赖边界

业务代码创建状态节点统一使用 `createState`，不直接使用 Solid 的 `createSignal`。Foundation 内部可以使用 `createSignal` 实现响应式能力。
业务用 `val(upstream)` 读取上游 State。切换分支后，下游只跟随当前分支实际读取的 State。组件基础设施读取的响应式 Props 仍可携带 Solid 原生依赖。

第三方已经提供 accessor／setter 时，通过胶水工具接入 State。

```ts
const count = createStateFromSignal(readCount, setCount)
val(count) // 读取第三方当前值。
count.set(n => n + 1) // 在 State 中计算，再把完成值交给第三方 setter。
const status = createStateFromAccessor(readStatus)
val(status) // 跟随只读来源。
```

`collapse()` 手动推进当前待办，返回当前同步完成值。val 读取时自动坍缩；重复坍缩复用已完成的步骤，遇到异步等待时保留当前完成值。首次尚无完成值时传播原生 NotReady。
`createStateFromSignal` 使用 State 的 set 登记写入，随即调用 collapse，将当前完成值交给第三方 setter。相对函数由 State 执行一次，第三方接收计算结果。等待中的步骤仍按 State 的同步前缀语义处理。
`createStateFromSignal` 的 accessor 与 setter 均为必填。`createStateFromAccessor` 显式传入空 setter 复用同一实现；仍返回普通 State，本地 set 不写回第三方，后续来源变化会覆盖本地值。两者均在消费时读取来源，第三方继续持有原始数据。

## 原生异步接入边界

已经存在的 Promise 由原生 async 设施观察，完成可见性与通知沿用原生调度；不人为规定首次 read 前不得观察，也不为此另建 Promise 或制造待用户选择的时间规则。原生读取端须真实接入 NotReady、Loading 与错误，不能以普通 JavaScript current 加 catch／fallback 仿造原生完成状态。queue signal 负责待办失效，不代替原生 async value。

State 通过 val、slice 与 then 交付当前值和完整工作，业务组件不承担内部追踪补偿。原生初始来源、相对更新项和异步切片分别遵守各自的执行与等待合同。

## 原生等待与完成值类型

`val(pendingState, 0)` 在首次未就绪时同样抛 NotReady，完成 null／undefined 才选默认值。派生计算读取未就绪来源时传播原生等待，不把 undefined 代入算术形成 NaN。State<T> 的 T 继续表达完成值，slice 返回 Promise<T>；不因等待给同步读取增加 undefined。

Core 持有完成值与待办，autoTrackRunner 管理来源依赖通知，TodoStepsManager 管理一次读取选中的工作。业务 updater 至多执行一次、错误缓存与 tracked Source 的原生异步恢复分别由测试证明。生产完成状况以实施详情和验证证据为准。


## map 的工具层边界与当前差异

createState 与 state 使用统一的 compute／sideEffect 表达转换，不提供 map 选项或独立映射机制。返回 State 或 Promise 继续沿原有读取协议跟随。state 的 defaultValue 与 withDefault 保留。业务数据里的 map 属性仍是普通数据；createState 仅含 map 的第二项对象按普通值解析，不添加旧 API 拒绝或兼容逻辑。

转换函数未执行前，函数内的来源尚未被发现；首读前的本地覆盖不会为了发现依赖而提前执行转换。字段 getter 在转换期间读取其他 State 时，则按真实读取建立依赖，后续可以切换来源。

本轮先按上述合同修正文档与行为测试，再实施读取波和共享产物。旧实现对未读取节点的传播门控、派生内部强制完整等待、挂起闭包改读当前输入，都属于待修正的差异，不作为必须保留的合同；实现是否满足以冻结测试及后续实际验证结果分别说明。
