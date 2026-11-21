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
