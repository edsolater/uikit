State 保存一个可更新的来源。业务可以把它交给其他组件，也可以调用节点自身（如 `count()`）或 `val(count)` 读取完成值。API 签名与典型写法见 [State API 契约与示例](../doc/State%20API契约与示例.md)，调用次数、提交时机与作用域示例见 [State 默认惰性设计](../doc/State默认惰性设计.md)。

# 按需读写

- `createState(fn)` 登记初始化函数，`.set(fn)` 登记相对更新。仅创建、写入或传递 State 引用时，这些函数不执行。首次读取会应用此前仍有效的更新。直接赋值取代之前尚未消费的更新，相对更新依次使用上一步的完成值。同一条更新一旦成功返回，其后等待的步骤不会重放它。更新函数读取其他响应源也不会留下持续订阅。
- 写入立即登记，订阅按 Solid 的提交时机收到变化。实际读取才消费待办并缓存完成值。来源已就绪时，读取同步返回。没有新写入或依赖变化时，重复读取复用同一个结果对象。读取末端派生时沿依赖向上读取，遇到有效缓存便直接复用。
- `createState(upstream)` 和从 State 派生时，声明即关联上游。已接受的上游变化使整个显式依赖链失效，即使中间一层最终算出同值。已建立的上游依赖提交变化时，撤销此前的本地覆盖。任意计算函数的内部依赖在实际运行时由 Solid 跟踪，切换分支时也以实际读取的来源为准。
- 固定初值的 State 直接写入完成值时，按 `equals` 判断是否发布，即使当时无人读取。默认采用 Solid 相等判断，自定义比较返回 `true` 时，公开读取保留已发布的值，原始 Source 仍可保留新输入。`equals: false` 时等值写入也会发布。计算型上游的等值覆盖边界见 [上游变化与本地覆盖](../doc/State默认惰性设计.md#上游变化与本地覆盖)。
- 渲染、Effect、派生或插件对 State 的实际读取都会消费值，有效缓存可直接复用。插件成员安装到原 State。History 通过 `trackChanges` 主动观察结果。`unobserved` 在最后一个实际订阅退出时通知，普通裸读不建立订阅。

# 来源与完成值

- `state(source)` 供调用方从已有来源取得可写 State。转换具有幂等性：`const node = state(source)` 之后，`state(node) === node`，插件也随原节点保留。其他来源通过 `createState` 创建节点。
- `state(source, { defaultValue })` 创建带默认值的独立节点，来源完成为 `null` 或 `undefined` 时选用默认值；`false`、`0` 和空字符串保留。来源与默认值的后续变化持续传入，写入该节点只改变自身。函数默认值在选中且实际读取时执行，未变化时复用结果。异步来源先等待完成，再判断是否回退。空 options 与省略 options 一样保留已有 State 的身份。
- 普通函数也是 Source 的合法值。`val(state(handler))` 取得函数本身；`createState(() => compute())` 登记需要按需执行的计算。
- State 保留当前原始 Source。拥有 State 的内部设施可通过 [state-source.ts](./state-source.ts) 读取该来源。例如，受控 Props 可以区分显式声明的 `undefined` 和当前读得 `undefined` 的 StateView。此 accessor 仅供内部使用。
- `stateView(source)` 原样返回已有 StateView，普通值转换为只读视图。入口判定来源身份时不订阅 Props 的声明形状。函数来源沿用 Solid Memo 的求值时机，计算返回的普通函数保留为数据。转换选项仅提供 `map`，在取得视图后应用。等待展示和错误处理由原生 UI 边界负责。
- `derive(base, mapper)` 的第一项必须是 State。映射返回新的 State，可直接作为下一次 `derive` 的上游。mapper 在 `untrack` 中执行：例如 `n => n + offset()` 只在执行时取当时的 offset。单独更新 offset 保留已有派生结果和下游本地覆盖；base 有效更新后，下一次消费按新的 base 和当时的 offset 计算。mapper 返回的 Source 继续按下文的结果读取协议展开。
- `derive(base, mapper)` 通过 `createState(base, { map: mapper })` 创建节点。显式来源在创建时交接，mapper 按需且在 untrack 中运行，节点组装由 createState 内部完成。
- `mapSource(source, mapper)` 接收普通 Source，返回只读 StateView。
- 从 State 继续派生时，mapper 在实际读取时执行。映射保留 mapper 交回的结果或 Promise 身份，再递归读取完成值。若 mapper 返回 U，派生节点类型为 `State<Val<U>>`，后继 mapper 接收完成值。Promise 兑现为 StateView 后继续跟随该视图的变化。完成值相等时沿用已有发布结果，消费者动作仍可去重。
- `val(source, defaultValue)` 递归取得完成值，只在结果为 `null` 或 `undefined` 时选用默认值。省略默认值则保留原值。函数默认值仅在选中时执行，其结果沿同一协议读取。

# 等待与失败

同一 PromiseLike 按身份复用视图、完成值及失败。固定 Promise 的身份缓存随来源回收，首个消费者退出后其余消费者仍可读取。独立派生仍归自己的响应式作用域。UI 读取挂起或失败的来源时，由最近的原生 `Loading` 或 `Errored` 边界处理。等待和失败沿读取链传播，包括设置了 `val` 默认值的读取。浏览器示例见 [AsyncState](./AsyncState.example.tsx)。
