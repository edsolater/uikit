State 的计算默认按需执行。业务可以照常创建状态、写入更新、声明派生和读取结果。Foundation 负责决定何时求值，业务调用无需传入 `lazy: true`。

这是待实现的设计。目前 `derive` 会在创建时执行 mapper，显式开启 `lazy: true` 的 State 在首次读取前也可能丢失相对更新。现行接口详见 [State API 契约与示例](./State%20API契约与示例.md)。

# 登记更新与实际读取

`createState` 可以接收已经得到的值，也可以接收计算函数。`createState(compute)` 保留函数，等需要结果时才执行。`createState(compute())` 接收的是 JavaScript 已经算好的值。

`state.set(...)` 在调用时登记更新，相关缓存可以当场标记为失效。已有的依赖关系继续用于追踪变化。传入 `.set(previous => next)` 的函数等到结果被读取时才执行。首次读取也要应用此前登记的更新。

`derive(source, mapper)` 声明一个可继续传递的来源。读取它时，Foundation 沿实际需要的依赖向上求值，遇到仍然有效的缓存就复用，再把经过的计算结果缓存下来。计算中读取的来源继续建立响应式依赖。上游有新变化时，受影响的结果等到下次读取再求值。

这里的「坍缩」指第一次实际读取把待求值的来源变成一个可复用的结果。`val(source)`、直接调用可调用的 State，以及渲染或 Effect 中的实际读取，都会消费结果。传递来源引用本身不会启动计算。

# 读取时复用同一个结果

下面是设计落地后的预期行为。第二次读取用对象引用相等来验证缓存复用。

```ts
const count = createState(() => 1)
count.set(n => n + 1)
const view = derive(count, n => ({ count: n }))

const first = val(view)  // 首次求值，得到 { count: 2 }
const second = val(view) // 复用缓存
first === second        // true

count.set(n => n + 1)
const third = val(view) // 缓存失效后的首次读取，得到 { count: 3 }
first === third        // false
```

同步来源在读取它的同一次调用中求值并返回结果。返回 Promise 的来源继续由已有的异步机制处理等待与失败。计算何时启动由读取决定，业务沿用原来的使用方式。

# 落地时验证

- 在首次读取前创建 State、登记更新并传递派生来源，确认初始化函数、更新函数和 mapper 都尚未执行。第一次读取应包含已经登记的更新。
- 追踪上游变化，确认既有订阅仍能读取新结果。两次读取之间没有相关变化时，应返回同一个对象引用。相关变化发生后，下一次读取才重新求值。
- 默认按需行为成立后，移除 State 的 `lazy` 配置与显式调用。当前运行时代码中的两处调用分别用于[受控 Props 字段来源](../../components/tools/propDefinition.ts)和 [Shadow Props 累加字段来源](../../components/tools/propsDeclaration/shadowProps.ts)。用原有用例检验这两个入口仍按需取值。
