# State 兼容 Promise 协议

2026-11-21 记录。未来方向待讨论，当前只记录语义与未决项，不启动实现。

## 当前已经成立的来源与完成值

State 的内容类型表达完成值。Promise 作为输入来源时，由读取链等待它完成，再交付完成值；mapper 返回 Promise 时同样如此。

```ts
const request = Promise.resolve(3)

const number = state(request) // State<number>
const doubled = state(number, n => Promise.resolve(n * 2)) // State<number>
const record = state({ promise: request }) // State<{ promise: Promise<number> }>
```

前两项在等待结束后分别交付数字 3 与 6。第三项交付包含原 Promise 引用的普通对象，读取 record 不等待它的 promise 字段。

来源展开沿当前值的外层 State 与 Promise 包装继续读取，普通对象和数组本身就是业务值，读取链不会遍历它们的属性。业务确实需要持有 Promise 对象时，可以像第三项那样通过对象字段表达。

```mermaid
flowchart LR
    P[Promise 来源] -->|等待完成| S[State 的完成值]
    M[mapper 返回的 Promise] -->|等待完成| S
    O[含 Promise 字段的普通对象] -->|保留对象与字段引用| V[State 的对象值]
```

当前 API 与测试已包含 Promise 输入、异步 mapper 和完成类型的验证。这些验证不表示 State 节点自身已经具备 Promise 协议。当前类型工具里出现的 `State<Promise<T>>` 合成类型，也不能作为 UI 节点应该交付 Promise 的依据。`createState<Promise<T>>(input)` 中的泛型描述输入来源，API 对其输出仍推导为 `State<T>`。

[State 输入与完成值实现](../../src/foundation/createState/tools/state.ts) · [读取与完成类型](../../src/foundation/createState/read.ts) · [异步 mapper 行为](../../src/foundation/createState/tools/state-map.test.ts)

## 待讨论的方向

未来考虑让 State 节点自身兼容 PromiseLike 协议，使需要异步等待的调用方可以通过标准等待表达取得完成值。例如下方只是待讨论用法。

```ts
// 未来方向，当前契约尚未提供这一用法。
const node = state(Promise.resolve(3))
const value = await node
```

这一方向需要保持 State 的完成值模型。State<T> 的当前内容仍是 T，异步输入只是得到 T 的过程；显式包含 Promise 字段的对象依然作为普通业务值保存。

## 尚未裁定的行为

- then 的建立、调用或 await 是否构成消费，何时触发尚未执行的惰性计算。
- 一次 await 固定等待调用时选中的版本，还是会跟随等待期间后续写入的来源。
- 等待期间更新、失败、取消或所属作用域释放时，等待者取得什么结果。
- 对同一 State 的多次等待如何与现有缓存、订阅和资源清理协作。
- 普通 thenable 是否属于公开接入范围，以及结构上带有 then 的业务对象如何判定。
- State 的类型声明怎样表达标准等待与当前完成值，避免把来源包装误写成 UI 内容。

当前实现中的结构性 PromiseLike 判断与相关旧测试，只能说明现状。上述协议范围、执行时机和版本选择仍需用户裁定。讨论确定后再制定实现与行为验收，当前不依据这篇 TODO 改动实现或既有测试。
