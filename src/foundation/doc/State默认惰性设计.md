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

第一次读取包含此前登记的更新。直接赋值会取代尚未消费的旧更新。相对更新按顺序取得前一步的完成值，中途等待 Promise 或 StateView 时保留已经成功返回的前缀。一次性 updater 读取的普通响应源不会成为后续更新依赖。已经读过的 State 遵循 Solid 提交时机，例中第二次写入后用 `flush()` 明确观察的是新提交。

`state()`、`val(state)` 和渲染或 Effect 中的实际读取都能消费结果。History 的 `trackChanges` 主动订阅 State，因此即使没有组件读取，History 也可以成为消费者。

# 两层派生何时读取 State

下面逐层声明 `derive`。声明时就关联上游，初始化和两个 mapper 都等待实际读取。首次读到末端时，三者各执行一次。

```ts
createRoot(dispose => {
  const calls = { source: 0, first: 0, second: 0 }
  const source = createState(() => {
    calls.source++
    return { n: 1 }
  })
  const first = derive(source, s => {
    calls.first++
    return { base: s, doubled: s.n * 2 }
  })
  const second = derive(first, s => {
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

`secondValue.parent === firstValue` 检查的是对象身份。读过 `second` 后再读 `first` 和 `source`，这两层直接交付此前求出的对象。普通对象、原生 accessor 或 Props 作为映射来源时，沿用这些来源原有的读取和追踪时机。

# 上游变化与本地覆盖

固定初值 State 直接写入已知完成值时，Solid 可以在无人读取的提交阶段比较 `equals`。等值写入保留已发布的引用和下游的本地覆盖。原始来源仍能区分输入，例如按奇偶比较时，写入 `3` 后原始来源可以是 `3`，公开读取仍为此前发布的 `1`。`equals: false` 允许同值再次发布。相对更新函数仍等待消费才执行。

计算型来源只跟踪上一次实际求值时读取的依赖。分支条件变化后，计算尚未执行，尚未读取的新分支没有依赖关系。对已经建立的依赖，先提交本地覆盖、再提交真实上游变化时应以上游为准。后续独立提交的本地写入仍能生效，中途是否读取不应改变这个顺序。

一次有效写入进入上游后，后续依赖随之失效。中间的派生即使又算出相同结果，下游仍在读取时重新计算。结果相等时，实际消费者的动作可继续去重。

```ts
const input = createState(1)
const upstream = derive(input, value => value % 2)
const local = createState(upstream)
local.set(9)
flush()
console.assert(local() === 9)
input.set(3)
flush()
console.assert(local() === 1)
```

后续若调整 State 的求值或发布时机，可用初始化和更新的调用次数、空提交前后的对象身份，以及等值上游提交后本地覆盖是否保留来判断影响。比较动态分支或派生时，同时记录来源种类、owner 和真实消费者，以便复现相同的读取顺序。

# 队列的发布、读取与坍缩

State 用 Solid signal 保存队列。队列第一项是当前来源，其余项是等待执行的函数。传入普通值时，初始队列已有一项；传入函数时，初始队列为 `[undefined, initialize]`。队列长度本身表达是否有待办。

## 写入发布新数组，Solid 负责触发

```ts
// 伪代码
set(update) {
  setQueue(previous => previous.concat(update))
}

set(value) {
  setQueue([value])
}
```

`concat` 产生新的数组引用，signal 发布这次变化，Solid 通知实际订阅它的消费者。直接赋值用单项数组替换旧队列，旧待办随之退出。发布队列时没有消费者读取，就只留下待办。

上游变化需要让派生重新求值时，观察回调只登记新的初始化待办。业务函数的执行入口始终是读取队列。首次消费会安装原始来源的自动读取；即使当前值已有本地覆盖，这个原生消费者也会实际读取来源队列，建立后续来源恢复的观察。它可以执行原始初始化函数，当前本地值仍按已提交的队列交付。这个行为由“临时写入后，上游仍可再次接管”的外部契约要求。来源由原生 Effect 持续观察。它的读取阶段同样消费来源队列，动作回调只发布得到的数组。函数内部读取 UIKit State 时，当场建立队列变化的原生观察，通知只登记待办。这个通知观察在纯计算阶段运行，以保证一个消费者同时读取上下游时得到同一轮结果。

## 手动读取和自动读取共用入口

```ts
// 伪代码
read() {
  const items = queue()

  while (items.length > 1) {
    const next = items[1](items[0])
    items.splice(0, 2, next)
  }

  return items[0]
}
```

业务调用 `val(state)` 是手动读取。渲染、Effect、派生和 History 等响应式消费者读取 State 时，也进入同一条坍缩路径。自动消费者已经构成实际读取，会执行尚未完成的待办。

每一步成功返回后，才用 `splice` 把当前值和该步骤替换为下一值。这个数组的引用保持不变，已经成功的前缀保留在队列中。后一步等待或失败时，再次读取继续处理剩余步骤。步骤之间要先用 `val` 取得前一步的完成值。

队列剩一项时，循环自然跳过，直接交付第一项。使用者因而能观察到与缓存相同的结果和读取速度。这是没有剩余待办带来的效果，用来检验实现是否直接；实现只需处理队列，没有额外的缓存有效性标志。读取两次之间没有新的发布，两次返回同一结果对象。

```ts
const state = createState(() => ({ n: 1 }))
state.set(s => ({ n: s.n + 1 }))

const first = val(state)   // 初始化和相对更新各执行一次
val(state) === first      // true，队列已只有一项

state.set({ n: 9 })        // 发布新队列
val(state)                 // { n: 9 }
```

## 共享上游时保留原队列

上游和下游可能共享尚未消费的前缀。下游追加本地更新时，要保留对上游原队列的读取引用，再追加本地步骤。这样第一次读取下游会坍缩上游原队列，随后读取上游直接得到同一个结果。复制上游的函数列表会让同一前缀在两个数组里各执行一次。

```text
上游队列 → 坍缩成 [上游结果]
                  ↓
下游队列 → [取得上游原队列的结果, 本地更新]
                  ↓
             [下游结果]
```

## 修改后的路线检查

检查以可观察的行为和真正的执行入口为依据。

- 相对写入发布新数组，直接赋值替换旧待办。
- 手动读取与自动读取经过同一坍缩入口。
- 每一步成功后才修改原队列，重复读取复用已成功的结果。
- 初始化函数和 mapper 由队列消费执行；手动消费和原生自动消费均走 collapse。
- 订阅回调只登记待办。
- 业务结果保存在单项队列中，原生观察和消费端交付使用 Solid 自己的机制，业务结果依然位于队列第一项。
- 共享上游先坍缩上游原队列，后续读取取得相同对象。

实现入口见 [State 核心](../createState/state-core.ts)、[队列坍缩](../createState/state-queue.ts) 和 [val](../createState/read.ts)。外部行为契约见 [State SPEC](../createState/SPEC.md)。

## 核心的四个入口

`createStateCore` 为 State 和派生视图提供同一套核心算法。调用处按需要使用各入口。

| 入口 | 交付的行为 |
| --- | --- |
| `queue` | 取得当前可见的队列，让后继来源观察队列的发布。取得队列时保留待办。 |
| `write` | 登记相对更新或替换当前待办，并发布新的队列数组。 |
| `read` | 实际消费队列，展开为完成值，并按 Solid 的交付选项提供结果。 |
| `source` | 取得用于声明判定的原始来源，执行本地待办后仍保留来源实体。 |

`read` 和 `source` 共用队列选择与坍缩行为。前者继续沿 `val` 协议展开，后者在继承输入时保留输入视图本身，使内部声明查询可以区分来源实体与它当前读得的 `undefined`。
