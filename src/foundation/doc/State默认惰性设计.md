`createState` 把初始化和相对更新放到实际消费时执行，业务无需传 `lazy: true`。以 State 为起点的派生链也等到读取才计算。可观察的读写契约见 [State 规范](../createState/SPEC.md)。

设计出发点是把传递来源与读取结果分开。只传递 State 或从它派生的视图时，初始化、更新函数和 mapper 都保持待求值。这里的「坍缩」指实际读取让待求值的来源产生可复用的结果。

# 第一次读与之后的提交

`createState(compute)` 保留函数。若写成 `createState(compute())`，JavaScript 会在创建 State 前调用它。下面的例子无需组件作用域或订阅。

```ts
let initialized = 0
let updated = 0
const count = createState(() => {
  initialized++
  return { n: 1 }
})
function increment(previous: { n: number }) {
  updated++
  return { n: previous.n + 1 }
}
count.set(increment)
console.assert(initialized === 0 && updated === 0)

const first = count()
console.assert(first.n === 2 && initialized === 1 && updated === 1)
flush()
console.assert(val(count) === first)

count.set(increment)
flush()
console.assert(updated === 1)
const third = count()
console.assert(third.n === 3 && updated === 2 && third !== first)
```

第一次读取包含此前登记的更新。直接赋值会取代尚未消费的旧更新。相对更新按顺序取得前一步的完成值，中途等待 Promise 或 State 时保留已经成功返回的前缀。一次性 updater 读取的普通响应源不会成为后续更新依赖。已经读过的 State 遵循 Solid 提交时机，例中第二次写入后用 `flush()` 明确观察的是新提交。

`state()`、`val(state)` 和渲染或 Effect 中的实际读取都能消费结果。History 的 `trackChanges` 主动订阅 State，因此即使没有组件读取，History 也可以成为消费者。

# 两层派生何时读取 State

下面逐层声明 `state`。声明时就关联上游，初始化和两个 mapper 都等待实际读取。首次读到末端时，三者各执行一次。

```ts
createRoot(dispose => {
  const calls = { source: 0, first: 0, second: 0 }
  const source = createState(() => {
    calls.source++
    return { n: 1 }
  })
  const first = state(source, s => {
    calls.first++
    return { base: s, doubled: s.n * 2 }
  })
  const second = state(first, s => {
    calls.second++
    return { parent: s, label: String(s.doubled) }
  })

  console.assert(calls.source === 0 && calls.first === 0 && calls.second === 0)
  const secondValue = val(second)
  const firstValue = val(first)
  const sourceValue = source()
  console.assert(secondValue.parent === firstValue && firstValue.base === sourceValue)
  flush()
  console.assert(source() === sourceValue)
  console.assert(val(first) === firstValue)
  console.assert(val(second) === secondValue)
  console.assert(calls.source === 1 && calls.first === 1 && calls.second === 1)
  dispose()
})
```

`secondValue.parent === firstValue` 检查的是对象身份。读过 `second` 后再读 `first` 和 `source`，这两层直接交付此前求出的对象。显式来源的读取参与追踪。mapper 在 untrack 中接收完成值，即使读取 Props 字段时触发 getter，getter 内的读取也不会新增派生依赖。若 mapper 返回 State，消费派生结果时仍会展开并跟随它。

# 上游变化与本地覆盖

固定初值 State 直接写入已知完成值时，Solid 可以在无人读取的提交阶段比较 `equals`。等值写入保留已发布的引用和下游的本地覆盖。原始来源仍能区分输入，例如按奇偶比较时，写入 `3` 后原始来源可以是 `3`，公开读取仍为此前发布的 `1`。`equals: false` 允许同值再次发布。相对更新函数仍等待消费才执行。

计算型来源只跟踪上一次实际求值时读取的依赖。分支条件变化后，计算尚未执行，尚未读取的新分支没有依赖关系。对已经建立的依赖，先提交本地覆盖、再提交真实上游变化时应以上游为准。后续独立提交的本地写入仍能生效，中途是否读取不应改变这个顺序。

一次有效写入进入上游后，后续依赖随之失效。中间的派生即使又算出相同结果，下游仍在读取时重新计算。结果相等时，实际消费者的动作可继续去重。

```ts
const input = createState(1)
const upstream = state(input, value => value % 2)
const local = createState(upstream)
local.set(9)
flush()
console.assert(local() === 9)
input.set(3)
flush()
console.assert(local() === 1)
```

后续若调整 State 的求值或发布时机，可用初始化和更新的调用次数、空提交前后的对象身份，以及等值上游提交后本地覆盖是否保留来判断影响。比较动态分支或派生时，同时记录来源种类、owner 和真实消费者，以便复现相同的读取顺序。

首读交接负责把首次消费前已经登记的待办交给本次读取。例如初值对象 `{ n: 3 }`，登记 `+1` 再消费 `×2` 派生，首读必须为 `{ n: 8 }`，空 `flush()` 后仍复用同一结果对象。后续写入继续遵循原生提交时机。这是保留首读选择的行为依据。

# 完成值、待办与自然推进

State 的当前请求使用一份 StateWork 记录进度。value 独立保存已经成功取得的值，hasValue 区分从未完成与合法的 undefined。pending 只保存未完成工作；source 保留最后产出的原始来源实体，供声明查询使用。原始 State 节点、Promise 或函数数据的身份不能仅凭完成值重建，因此 source 不是另一份完成值缓存。

写入发布新的工作记录，由 Solid signal 通知真实消费者。相对更新保留前置请求，再追加相对步骤；直接来源覆盖旧待办，同时保留可交付的已完成值。没有实际读取时，登记不执行初始化、updater 或 mapper。

```text
write(relative)：发布含共享前置工作与相对步骤的新请求
write(source)：发布替换来源的新请求，保留已有完成值

advanceWork(request)：
  没有待办，直接交付 value
  顺序进入共享前缀、执行函数或读取来源
  函数成功返回后，把待办改记为返回来源，不再重放函数
  来源完成后更新 value，移除成功待办
  遇到必须等待的来源就停止，留下 value 与剩余待办
  全部成功后 pending 为空，后续读取直接复用 value
```

成功前缀可能已经形成当前值，整份工作仍未完成。Promise 尚未完成时不能当作新完成值，后面的相对 updater 也不能跳过它。错误不构成完成值，沿原生错误机制传播；同步读取可以保留原生状态包装，slice 的拒绝交付原始错误原因。undefined、null、false、0 和空串都是有效完成值，不能用真假判定是否曾经完成。

# val 的当下值与 slice 的整份工作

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

val(node) // 2，第一步已经成功，后续仍等待 request
const selected = slice(node) // 保持 pending，不能提前以 2 完成
request.resolve(10)
await selected // 11，同一 Promise 等整份捕获工作完成
val(node) // 11
prefixCalls // 1，成功前缀没有重放
```

val 和节点调用都推进当前工作至首个必须等待的异步阻挡。已有完成值时返回它，首次尚无完成值时传播原生 NotReady。渲染、Effect 与 History 的实际读取同样消费工作。只有正常等待允许交付已有值，业务错误不能伪装成等待。

slice 在调用时固定当前值连同已提交的整份剩余工作，始终返回标准 Promise，直到捕获工作全部完成才交付。后续推进不会替换已经返回的 Promise。slice 之后的新 set 不进入旧工作，旧结果也不得回写覆盖新节点。

```ts
const request = Promise.withResolvers<number>()
const node = createState(1)
val(node)
node.set(request.promise)
flush()
val(node) // 1，等待期间保留已成功值
const selected = slice(node) // 等待本次工作，不立即交付 1
node.set(7)
flush()
request.resolve(3)
await selected // 3
val(node) // 7
```

切片只固定入口 StateWork，不保存整条读取链的输入表。每项 State 来源任务在首次消费时绑定所选工作，显式 mapper 也只选一次自己的上游工作，等待恢复继续处理它。普通值和 Promise 没有工作版本选择，不创建这个绑定读端。并行片段推进同一份工作，复用已经成功的步骤；不要求不同 slice 调用返回同一个 Promise。

# 严格来源读取与业务同步读取

队列的 SourceReader 回调决定来源实体如何完成。State 核心传入 completeSource：任务直接持有 State 时，推进选中的内部工作，等其完整结果，不能把上游当前部分值当成该任务最终完成。普通值和 Promise 沿 val 协议读取。

用户计算函数明确写出的 val 仍只读取当下完成值，不会因位于 slice 上下文而变成严格等待。该区别保留业务函数的原意。显式映射首次尚无自身完成值时，可以用上游已有完成值形成当前映射前缀；若上游仍有待办，映射工作继续保留严格等待步骤，切片仍须等它完成。

```text
任务持有来源节点 → completeSource → 来源工作全部完成 → 后继步骤
用户函数显式 val → 当前已成功值或首次 NotReady → 用户函数自己的计算
```

# 严格推进与同步交付的分工

Core 的 finish 是严格工作入口，来源任务、显式映射和切片都使用它。State 节点负责公开的 read、value、completedOrThrow 与交付 Memo。当前工作语境可以维护来源观察，固定旧工作语境只推进，不能接管当前节点。slice 不处理同步前缀回退，因此仍等待完整结果。

```text
finish(work)：
  严格推进 work
  当前语境下维护来源观察；固定旧工作不安装观察

同步读取：
  推进当前工作
  正常等待 → completedOrThrow 统一选择已有前缀或继续等待
  业务错误 → 继续抛出

切片读取：
  finish(首次选中的入口工作)，等待全部完成
```

推进函数本身和原生公开 Memo 的读取都可能遇到等待，两个交付位置使用同一判断，不各自定义前缀政策。普通读取有 loadingValue 时由原生 Memo 交付；固定片段内业务显式 val 仍保持同步当前值语义。

# 共享前缀与重复读取

相对写入保存对前置 StateWork 的引用，不复制它的函数列表。advanceWork 用本次消费的遍历栈进入共享前缀，完成后把已成功结果交给后继。等待时也把成功前缀交给请求的当前值，剩余任务继续等待。遍历栈不保存依赖图或长期业务结果。

成功待办移除后不会再执行。空待办直接交付独立 value，重复读取保持同一对象引用；这体现缓存速度，不需要再保存一份结果。先读末端再读上游、先 slice 再 val，都共享已经成功的实际计算。

# 来源观察与生命周期

函数来源首次实际消费时，startReading 在 State 创建作用域安装原生 Memo。Memo 执行来源函数，以 `{ source: result }` 交接原始返回值，避免提前同化 Promise 或 thenable State。工作待办实际读取 `native().source`，让等待、恢复与错误经过原生 accessor。组件构建期间的 untrack 读取同样经过它，Solid 因而能够接续首次未就绪的组件读取。

首次同步求值以及初始 NotReady 后的首次成功都属于原请求。成功返回 Promise 的函数不因等待该 Promise 而再次执行；函数体读取未就绪来源而尚未成功返回时，原生计算继续重试。函数来源只记录自己实际访问的输入工作；这些输入仍为同一版本时推进原工作，换版时则登记新的待办。成功后来源失效也只登记待办，用户函数等下次实际消费才重新执行；旧原生计算保留这段等待期间的依赖。

原生 Memo 的成功返回封套就是“函数已成功”的依据，不再另存 outcome、blocked 或 queued 状态。是否已经安装来源计算，直接由已有作用域的释放端判断，不另存 started 标记。原始工厂返回的 State 在本地覆盖期间继续跟随；当前结果来源按实体身份维护，来自同一实体的新工作复用已有观察。两者同源时由原始返回源唯一观察。固定旧片段只推进捕获的工作，不替换当前节点的观察。

原始来源观察和当前完成值是不同事实。本地覆盖不能抹去原始来源的持续更新能力，source 查询也必须保留来源实体。创建 State 时的 owner 负责这些观察与交付端生命周期；短期消费者退出不销毁共享来源。切片等待不附着短期调用方 owner，不增加取消协议。

# 节点交付与核心推进

| 入口 | 责任 |
| --- | --- |
| queue / select | 取得当前提交的 StateWork，首读选择保留本轮本地提交时序，不执行用户算法。 |
| write / innerRecord | 登记本地更新或来源更新，发布工作记录；来源覆盖退出它取代的本地待办。 |
| read / value（state.ts） | 调用核心严格推进，再经过同一公开交付规则返回已有完成值。 |
| completedOrThrow（state.ts） | 统一正常等待、同步前缀、loadingValue 与业务错误的交付判断。 |
| finish | 所有严格推进的唯一入口；当前语境维护来源观察，固定旧工作只推进。 |
| completeSource | 严格读取任务持有的来源实体；固定片段只推进捕获工作。 |
| advanceWork / sourceWork | 共用顺序推进算法；前者取得完整完成值，后者保留终端原始来源。 |
| source | 提供声明查询所需的原始来源身份，不能用当前 undefined 代替来源节点。 |
| slice | 捕获已提交工作，通过原生 resolve 等待完整结果或拒绝，不以部分值提前结算。 |

源码中的 StateOptions 只由 State API 定义，Core 复用同一选项合同。

来源函数执行期间使用一个读取上下文，同时识别来源消费、交接真实消费者生命周期，并记录它自身实际访问的工作。来源消费直接推进队列，不经过公开值相等判断。只有未完成计算保留输入登记，成功或业务失败后退出；无 State 输入时不创建输入表。切片只保存入口工作，并不登记或合并其他计算的输入表。

State API 只持公开交付 Memo 和创建作用域，公开值遵循 equals 与 loadingValue，直接消费已有 queue.first／finish／observe；不复制工作结果，也不管理来源观察。Core 不再提供公开 read 包装，工作推进与节点交付各有唯一入口。

实现入口见 [State API](../createState/state.ts)、[State 核心](../createState/state-core.ts)、[工作推进](../createState/state-queue.ts)、[读取上下文](../createState/state-consumption.ts)、[切片](../createState/async/slice.ts) 和 [val](../createState/read.ts)。调用次数、错误、对象身份与读写顺序属于公共行为验收；私有队列长度不作为测试枷锁。结构审查另外核对完成值与待办的职责、函数分配、生命周期和无行为依据的冗余。
