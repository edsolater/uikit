本文整理 UIKit 当前 State 相关 API，供业务使用和后续契约修订。默认读取保留原生等待和失败，业务通过 UI 边界处理。

# 基本概念与入口

| 概念           | 含义                                                       |
| -------------- | ---------------------------------------------------------- |
| `State<T>`     | 可读取、可修改、可派生的状态                               |
| `Source<T>`    | 接受普通值或状态来源的输入类型，供组件 props、函数参数使用 |

业务常用 API 可从包根导入；仓库内部也可以从所属领域导入：

```ts
import { createState, state, withDefault, slice, val, createEffect, flush } from '@/foundation'
import { snapshot } from '@/capabilities/snapshots'
```

来源需要继续传递时保留 Source，在最终消费处读取。读取发生在响应式计算中时，会建立该计算对来源的依赖；保存 `val(source)` 得到的值，不会让这个变量自动跟随来源变化。

`createState` 默认按需计算。实际读取才执行计算，依赖未变化时重复读取复用同一个结果。`state` 将来源、映射与默认值统一接入同一条节点计算链。两个入口返回完整 State。createState 表达主动创建受控根节点，state 表达取得、跟随或展示计算；state 按只读方式使用属于约定，不依赖额外类型或禁止 set。

# 创建与读写

以下示例使用 `const count = createState(1)`。

可写的 `State<T>` 本身就是 `() => T`。参数需要 accessor 时可以直接传 `count`，接收方调用它时读取最新值。State 同时具有 then 协议，原生异步 signal 的计算直接返回 count 时会读取完成值。需要在原生 signal 的完成值中保存 State 实例，用 `{ source: count }` 保存身份，替换时同样交付含新节点的对象。

| API                           | 用法                                 | 当前行为                                                                                          |
| ----------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `state(source)` | `const node = state(props.label)` | 取得来源节点。再次调用 `state(node)` 返回同一节点；函数第一参数表示按需计算。 |
| `withDefault(source, fallback)` | `withDefault(props.label, '帮助说明')` | 表达补默认值。内部直接使用 state 的 defaultValue 配置，保留来源更新。 |
| `state(source, { defaultValue })` | `state(props.label, { defaultValue: '帮助说明' })` | 创建带默认值的独立节点，完成值为 null／undefined 时回退；来源更新持续传入，写入不回写来源。函数默认值只在选中时执行。 |
| `createState(value)`          | `createState(1)`                     | 创建 `State<number>`                                                                              |
| `createState<T>()`            | `createState<number>()`              | 初始值为 `undefined`，返回 `State<number \| undefined>`                                           |
| `createState(() => value)`    | `createState(() => expensiveInit())` | 初次读取时执行计算函数，持续跟随同步读取的依赖，返回 Promise 时由 Solid 等待                      |
| `state.set(value)`            | `count.set(3)`                       | 登记新值并返回 State 自身。与当前值严格相等时不通知变化                                           |
| `state.set(previous => next)` | `count.set(n => n + 1)`              | 登记相对更新，消费时按顺序执行回调并传入上一步的完成值                                           |
| `val(source)`                 | `val(count)`                         | 读取当前值，递归解除 State、PromiseLike 包装；等待和失败由 Solid 传播，真正完成的空值仍是空值 |
| `val(source, fallback)`       | `val(count, 0)`                      | 最终结果为 `null` 或 `undefined` 时使用 fallback；fallback 可以是函数                             |
| `state._read()`                | `count._read()`                       | 内部读取接口，业务通过节点自身或 `val()` 读取完成值                                  |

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
| `state(source)` | `state(count)` | 原样返回已有 State，其他来源转换为 State。 |
| `state(source, mapper)` | `state(count, n => n * 2)` | 建立独立映射节点。mapper 在 untrack 中执行。 |
| `state(source, { map })` | `state(count, { map: n => n * 2 })` | 函数第二参数的 options 写法。 |
| `state(source, { map, defaultValue })` | `state(count, { map: format, defaultValue: '/' })` | 先取得映射完成值，再对 null／undefined 应用默认值。 |
| mapper 返回 State | `state(selected, id => states[id])` | 继续跟随返回节点的当前值。 |
| `snapshot(tree)` | `snapshot({ count, values: [count] })` | 递归读取树中的 State，取得当前快照。 |

业务只想给来源补上默认值时，优先用 `withDefault(source, fallback)` 表达该意图。需要同时转换、映射或配置节点时使用 state。两个入口共用同一份默认值处理。

`state(fn)` 接入计算来源。需要交付函数数据时使用 `state(() => handler)`，返回的 handler 保持为数据。多来源的只读计算同样使用 state 的函数形式。

```ts
const count = createState(1)
const doubled = state(count, n => n * 2)
const label = state(doubled, n => String(n))
createEffect(label, value => console.log(value))
```

从 State 派生时，依赖在声明时关联，mapper 等到读取才执行。依赖没有变化时，重复读取复用同一份结果。上游接受写入后会使派生失效，完成值的相等判断仍可为消费者动作去重。派生 State 属于创建时的响应式作用域。

多个来源共同决定一个需要复用的结果时，在同一个计算函数里读取它们。价格或数量更新后，下次读取总价会重新计算。

```ts
const price = createState(10)
const quantity = createState(2)
const total = state(() => val(price) * val(quantity))
```

# 同步与异步使用同一读取链

假设 `request` 是已经创建好的 `Promise<number>`。

| 用法                                                    | 行为                                                               |
| ------------------------------------------------------- | ------------------------------------------------------------------ |
| `createState(request)`                                  | 返回 `State<number>`，`val()` 读取完成值              |
| `createState(outsideState)` | 返回内容值的可写 State，持续跟随上游，无需先调用 val               |
| `createState(() => outsideState)`                       | 计算可直接返回来源，由基础层读取内容并建立依赖                     |
| `createState(() => loadItem(val(selectedId)))`          | 原生计算跟随依赖，等待本次请求；旧请求不会覆盖新的来源             |
| `state.set(request)`                                    | 替换来源，由结果计算等待；后续相对更新由基础层接续                 |
| `state(request)`、`val(request)`                    | 默认 pending/失败进入 Solid 机制，不附加 undefined 或吞错          |
| `val(request, 0)`                                       | 等待和失败交给 UI 边界，只有完成后的 null/undefined 使用 0         |
| `state(selected, id => loadItem(id))`                      | mapper 的 Promise 由 Solid 等待，输出完成值，后续派生也接收完成值 |

`createState<T>` 接受完整来源，包括普通值、PromiseLike、State 以及返回这些来源的计算函数，结果使用递归展开后的 `Val<T>`；`equals`、`loadingValue` 和相对更新的 previous 均针对内容值类型。Promise 完成后得到的 State 也会继续跟随其变化。直接传入 State 或计算来源时，下游可独立写入而不回写上游，后续上游变化继续驱动下游；无需在业务层用 Effect 搬运值。

首次读取 State 时会应用此前登记的更新。已有生效值时，后续写入沿用 Solid 的提交时机。Promise 仍由基础层接续，更新函数接收完成值。Loading 负责渲染等待。 函数来源的内部读取通过原生同步 Memo 传播等待和错误；同一请求恢复只继续原工作，初始 NotReady 后首次成功也不发布替代工作，只有来源身份变化才登记新工作。内部交接位于纯计算阶段，Loading 的恢复无需等待业务 Effect 的动作回调。

`options` 支持 `name`、`equals`、`loadingValue`、`unobserved` 和 `ownedWrite`。确实需要从计算作用域写入时才启用 `ownedWrite`。如果要把 State 对象本身作为数据保存，可以放入普通对象字段，例如 `createState({ reference: outsideState })`。

val 的默认函数仅在最终完成空值时执行，返回稳定 Promise 时仍由 Solid 等待。state 的 options 支持 map 与 defaultValue。等待和失败展示由 Loading、Errored 负责。裸 Promise 的原生读取端按身份复用，首消费者释放不会终止后续消费者。不要在响应式读取中每次创建新 Promise 再交给 val，包括默认函数每次返回新 Promise；只读异步计算使用 state 的函数来源或映射形式；需要调用方控制时使用 createState。

```tsx
const selectedId = createState('A')
const item = state(selectedId, id => loadItem(id))

<Errored fallback={error => <p>失败：{String(error())}</p>}>
  <Loading fallback={<p>读取中</p>}>
    <h2>{val(item).title}</h2>
  </Loading>
</Errored>
```

`Loading`、`Errored` 从包根或 Foundation 导入，直接对应 Solid 2 原生边界；异步完成后继续渲染，错误由最近的 Errored 展示。后续请求等待时，Loading 遵循原生语义，可能保留已显示内容，不等同于每次都强制显示 fallback。

## 从 State 切片读取完成值

State<T> 的 T 是完成值。val 同步取得当下已经成功形成的值；slice 静态捕获调用时当前值和已经提交的整份剩余工作，返回标准 Promise<T>，直到捕获工作全部完成才交付。已经存在当前值不代表整份工作完成。

```ts
const fromValue = state(3)
const fromPromise = state(Promise.resolve(3))
const fromFunction = state(() => 3)
const fromAsyncFunction = state(() => Promise.resolve(3))

const first = slice(fromValue) // Promise<number>
const second = slice(fromPromise) // Promise<number>
const third = slice(fromFunction) // Promise<number>
const fourth = slice(fromAsyncFunction) // Promise<number>
```

同步值也统一返回 Promise。slice 在调用时固定根来源并开始实际消费，当前读取或计算失败通过 Promise 拒绝交付。val 保持同步：有完成值时交付当前值，首次尚无完成值时通过 NotReady 进入原生等待边界。错误沿原生错误机制传播，不因有旧值而吞错；slice 拒绝交付原始错误原因。

```ts
const request = Promise.withResolvers<number>()
const node = createState(request.promise)
const selected = slice(node)

node.set(7)
flush()
request.resolve(3)

await selected // 3，本次来源是原 request
val(node) // 7，当前节点已经接受新写入
```

本次读取实际访问过的 State 保留其选中队列，等待恢复继续使用同一读取上下文。分支尚未执行时不会预读它的来源。切片和普通读取共享成功结果，来源没有变化时，await slice(node) 得到的对象与随后 val(node) 相同，成功完成的计算步骤不重复执行。

### 成功前缀与完整结果

```ts
const request = Promise.withResolvers<number>()
const node = createState(1)
val(node)
node.set(n => n + 1)
node.set(() => request.promise)
node.set(n => n + 1)

val(node) // 2，读取推进到首个必须等待的异步阻挡
const selected = slice(node) // 保持 pending，包含调用时已经提交的全部工作
request.resolve(10)
await selected // 11，同一次 Promise 现在才完成
val(node) // 11，成功步骤不会重新计算
```

Promise 尚未完成时不会产生新完成值，后面的 updater 不能先执行。slice 之后的新 set 不进入旧切片，旧结果不覆盖当前的新值。同一请求的后续推进不替换已经返回的 Promise，不要求不同 slice 调用拥有相同 Promise 身份。

任务显式持有来源 State 时，内部严格读取该来源工作的完整结果；用户函数写出的 val 则始终表达当前值读取。只传递节点或登记更新不执行算法，初始化、updater、mapper 与实际消费者动作的调用次数和对象引用用于验证成功结果没有重复计算。

### then 调用与标准 JavaScript 时序

State<T> 兼容 PromiseLike<T>，直接调用 node.then(...) 时同步切片，随后按标准 Promise 执行回调。await node、Promise.resolve(node) 和标准 Promise 的 resolve 回调会按 JavaScript 的 thenable 调度调用 then；来源在 then 真正执行时固定。代码写出 Promise.resolve(node) 的瞬间，不能据此认定 State 的 then 已经运行。

```ts
const count = createState(1)
const settled = Promise.resolve(count)
await settled // 1

count.set(2)
flush()
await settled // 仍为 1
await count // 新的 then 调用读取 2
```

已经结算的 Promise 保持该次结果。新的 slice 或 then 调用选择新的当前来源。切片等待独立于等待方的短期作用域，等待方退出不会取消已开始的标准 Promise；来源节点继续遵循自身的生命周期。

### 对象字段保留来源身份

通过 Promise 传递节点身份时，用对象字段显式表达，再由 state 的 mapper 取回该节点。Promise 交付稳定对象，state 继续跟随 mapper 返回的来源。

```ts
const count = createState(1)
const packet = Promise.resolve({ source: count })
const followed = state(packet, record => record.source)
await followed // 1

count.set(2)
flush()
await followed // 2
const delivered = await packet
delivered.source === count // true
```

原生 Solid 2 的 createSignal 计算直接返回 State 时也会按 thenable 协议取得完成值。需要保存节点实例时交付 `{ source: count }`，再从对象字段取得该实例。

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
    S[State 当前队列] -->|val 或节点调用| V[当前值的同步读取]
    S -->|slice 或 then 实际调用| Q[本次选中的队列]
    Q --> W[Promise 完成值]
    N[后续写入的新队列] --> V
    O[含 Promise 或 State 字段的对象] -->|保留属性引用| W
```

# 响应式动作与清理

| API                             | 用法                                                                | 当前行为                                            |
| ------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------- |
| `createEffect(source, action)`  | `createEffect(count, n => update(n))`                               | 自动读取单个来源，再执行动作                        |
| `createEffect(sources, action)` | `createEffect([price, quantity], ([p, q]) => update(p, q))`         | 自动读取每项来源，保留位置关系                      |
| `createEffect(compute, action)` | `createEffect(() => val(count) * 2, n => update(n))`                | 第一阶段计算并跟踪依赖，第二阶段执行动作            |
| 异步计算形式                    | `createEffect(() => loadItem(val(selectedId)), item => show(item))` | 计算函数直接交给 Solid，可进入原生异步计算路径      |
| 动作返回清理函数                | `createEffect(source, value => subscribe(value))`                   | subscribe 若返回清理函数，由 Solid 管理本轮资源释放 |
| `onCleanup(cleanup)`            | `onCleanup(() => connection.close())`                               | 在当前响应式作用域登记清理                          |

Effect 使用优先级：单来源 → 多来源数组 → 计算函数。不要为了形式上采用单来源而制造无意义的派生状态。

第一阶段读取和跟踪依赖，第二阶段执行动作；动作中的读取不隐式增加依赖。动作返回的清理函数由 Solid 生命周期管理。

# 辅助与内部能力

| API                            | 入口与用法                                                   | 当前状态                                      |
| ------------------------------ | ------------------------------------------------------------ | --------------------------------------------- |
| `isState(value)`               | 包根／Foundation                                             | 判断可写 State                                |
| `stateBrand` | 包根／Foundation                                             | 身份标记，业务通常不需要操作                  |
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

- [state.ts](../createState/state.ts)：创建可写节点并接入队列的读写能力。
- [tools/state.ts](../createState/tools/state.ts)：统一来源转换、映射与默认值，保留无加工的已有节点身份。
- [tools/with-default.ts](../createState/tools/with-default.ts)：补默认值的语义快捷入口。
- [read.ts](../createState/read.ts)：val 及其类型。
- [source.ts](../createState/source.ts)：来源类型。
- [async/promise-like.ts](../createState/async/promise-like.ts)：Promise 输入的识别与原生读取。
- [async/slice.ts](../createState/async/slice.ts)：将 State 本次固定来源交给标准 Promise。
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

普通 KitContext 初始化时连接当前父级并提供具名节点。useKitContext 读取最近或指定祖先的数据，遇根停止，未命中返回 undefined；未提供应用根时沿用原生 Context 错误，不自动创建根。
