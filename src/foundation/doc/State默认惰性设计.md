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

# 队列的发布、读取与坍缩

State 用 Solid signal 保存队列。队列第一项是当前来源，其余项是等待执行的函数，也可以包含尚未消费的共享前缀队列。传入普通值时，初始队列已有一项；传入函数时，初始队列为 `[undefined, initialize]`。队列长度本身表达是否有待办。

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

显式派生沿用 State 的上游队列。上游发布时登记映射待办。消费待办时，先读上游完成值，再用 `untrack(() => mapper(value))` 生成结果。重新消费只剩一项的队列会取得上次结果。mapper 返回 State 时，其后续更新仍能接管下游本地写入，mapper 自身的调用次数只随显式来源的消费而变化。

## 函数来源的持续观察

对于 `createState(() => ...)`，首次消费还要安装原始来源的原生计算，让后续来源变化可以接管本地覆盖。来源观察使用同步原生 Memo，读取入口直接返回它的 accessor。State 消费这个 accessor，等待与错误由原生计算沿读取链传播。

```ts
// 伪代码
installSourceReader(queue) {
  let first = true
  return createMemo(() => {
    const publish = !first
    first = false
    const next = selectInitialOrPendingQueue(queue)
    collapse(next)
    if (publish) record(next)
    return next
  }, { sync: true })
}
```

首次同步求值已经向当前读取者交付了同一份队列，额外发布它会重复通知。来源第一次进入等待后，原生 Memo 在 Promise 就绪时恢复计算；此时得到的新队列需要在纯计算阶段登记，让正在等待的消费者继续读取。队列交付若放入业务动作阶段，会使 Loading 的恢复依赖尚未获准执行的动作，形成相互等待。

来源函数始终在原生 Memo 的计算中求值。函数内部读取 UIKit State 时建立队列变化的观察，通知只登记待办；实际消费这个待办时，在 State 的创建作用域替换原生读取入口。切换分支后，Solid 跟踪本次真正读取的原生信号，旧分支的订阅随旧入口释放。原生信号引发的自动重算也经过同一个入口。

队列的原生观察属于本轮来源计算。它重算或销毁时，Solid 清理本轮子观察；State 无需另存观察 owner 或手动释放这批子观察。创建 State 时的原始作用域负责来源计算和消费端交付的生命周期。

当前来源待办直接读取原生 accessor，因此 pending 与错误沿原生读取链传播。安装过程不再捕获错误后额外包装成另一条抛错待办。当前消费的是本地写入结果时，安装原来源计算也不代表消费它的 accessor，原来源的等待不会遮盖已经完成的本地值。

## 手动读取和自动读取共用入口

```ts
// 伪代码
read() {
  if (started) return val(collapse(selectQueue()))
  let result
  try {
    result = collapse(selectQueue())
  } finally {
    if (!started) installSourceReader()
  }
  return val(result)
}
```

业务调用 `val(state)` 是手动读取。渲染、Effect、派生和 History 等响应式消费者读取 State 时，也进入同一条坍缩路径。自动消费者已经构成实际读取，会执行尚未完成的待办。

来源待办在被消费时安装自己的原生读取入口。本地写入可能已经覆盖这个待办，所以读完当前队列后，还要安装尚未启动的原始来源观察。安装放在 `finally` 中：即使本地相对步骤等待或失败，上游后来仍能覆盖这些本地待办；原始来源的等待也不会遮盖已经完成的本地值。

没有计算来源时，创建阶段将 `started` 置为 `true`，表示无需安装来源读取；已经安装的来源也保持这个状态。它们直接坍缩并交付当前队列，不进入首次安装的 `try/finally`。来源失效后产生的新待办仍在实际消费时替换原生读取入口。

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

共享前缀直接保存原队列数组，不包装成递归调用 `collapse(previous)` 的函数。读取时用临时遍历栈依次进入前缀；前缀只剩一项后，将其完成值替换到后继队列中，再继续消费本地步骤。连续相对写入形成再长的共享前缀，也不会占用等长的 JavaScript 调用栈。成功的前缀仍被原地缩短，随后单独读取上游不会重复运行函数。队列已经只有一项时直接返回，不建立遍历栈。

```ts
// 伪代码：栈只服务于本次消费，不持有依赖关系或业务结果。
collapse(queue) {
  if (queue.length === 1) return queue[0]
  const parents = []
  let current = queue
  while (true) {
    if (current.length === 1) {
      if (parents.length === 0) return current[0]
      const value = current[0]
      current = parents.pop()
      current.splice(0, 2, value)
    } else if (isSharedPrefix(current[1])) {
      parents.push(current)
      current = current[1]
    } else {
      const value = current[1](current[0])
      current.splice(0, 2, value)
    }
  }
}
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

`createStateCore` 为创建和映射节点提供同一套核心算法。创建、读取、写入与来源交接各自承担明确职责。

| 入口 | 交付的行为 |
| --- | --- |
| `queue` | 取得当前可见的队列，让后继来源观察队列的发布。取得队列时保留待办。 |
| `write` | 登记相对更新或替换当前待办，并发布新的队列数组。 |
| `read` | 实际消费队列，展开为完成值，并按 Solid 的交付选项提供结果。 |
| `source` | 取得用于声明判定的原始来源，执行本地待办后仍保留来源实体。 |

`read` 和 `source` 共用队列选择与坍缩行为。前者继续沿 `val` 协议展开，后者在继承输入时保留输入节点本身，使内部声明查询可以区分来源实体与它当前读得的 `undefined`。

State 节点自身（如 `count()`）就是完成值 accessor，直接交给 Solid 或业务调用也须展开内部 State、Promise。`val(source)` 则是所有来源的通用读取边界，还要支持State 返回嵌套节点或 Promise。两者各自承担读取契约；不能删掉任一边界的展开，也不为省去最终普通值的检查而增加身份登记、品牌或另一份缓存。
