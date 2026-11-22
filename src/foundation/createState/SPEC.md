State 保存一个可更新的来源。业务可以把它交给其他组件，也可以调用节点自身（如 `count()`）或 `val(count)` 读取完成值。API 签名与典型写法见 [State API 契约与示例](../doc/State%20API契约与示例.md)，调用次数、提交时机与作用域示例见 [State 默认惰性设计](../doc/State默认惰性设计.md)。

# 按需读写

- `createState(fn)` 登记初始化函数，`.set(fn)` 登记相对更新。仅创建、写入或传递 State 引用时，这些函数不执行。首次读取会应用此前仍有效的更新。直接赋值取代之前尚未消费的更新，相对更新依次使用上一步的完成值。同一条更新一旦成功返回，其后等待的步骤不会重放它。更新函数读取其他响应源也不会留下持续订阅。
- 写入立即登记，订阅按 Solid 的提交时机收到变化。实际读取才消费待办并缓存完成值。来源已就绪时，读取同步返回。没有新写入或依赖变化时，重复读取复用同一个结果对象。读取末端派生时沿依赖向上读取，遇到有效缓存便直接复用。
- `createState(upstream)` 和从 State 派生时，声明即关联上游。已接受的上游变化使整个显式依赖链失效，即使中间一层最终算出同值。已建立的上游依赖提交变化时，撤销此前的本地覆盖。任意计算函数的内部依赖在实际运行时由 Solid 跟踪，切换分支时也以实际读取的来源为准。
- 固定初值的 State 直接写入完成值时，按 `equals` 判断是否发布，即使当时无人读取。默认采用 Solid 相等判断，自定义比较返回 `true` 时，公开读取保留已发布的值，原始 Source 仍可保留新输入。`equals: false` 时等值写入也会发布。计算型上游的等值覆盖边界见 [上游变化与本地覆盖](../doc/State默认惰性设计.md#上游变化与本地覆盖)。
- 渲染、Effect、派生或插件对 State 的实际读取都会消费值，有效缓存可直接复用。插件成员安装到原 State。History 通过 `trackChanges` 主动观察结果。`unobserved` 在最后一个实际订阅退出时通知，普通裸读不建立订阅。

# 来源与完成值

- `state(source)` 表达取得、跟随来源与展示计算；返回完整 State，按只读方式使用是约定，不额外限制写入。转换具有幂等性：`const node = state(source)` 之后，`state(node) === node`，插件也随原节点保留。需要调用方主动建立并控制根节点时使用 `createState`。
- `state(source, { defaultValue })` 创建带默认值的独立节点，来源完成为 `null` 或 `undefined` 时选用默认值；`false`、`0` 和空字符串保留。来源与默认值的后续变化持续传入，写入该节点只改变自身。函数默认值在选中且实际读取时执行，未变化时复用结果。异步来源先等待完成，再判断是否回退。空 options 与省略 options 一样保留已有 State 的身份。
- `withDefault(source, defaultValue)` 表达给来源补默认值，接受普通值和 State 等来源，内部只转交 `state(source, { defaultValue })`。默认判断、异步处理和持续跟随由 state 保持唯一实现。
- `state(fn)` 登记计算来源，按需求值并跟随函数内的真实依赖。交付函数数据使用 `state(() => handler)`，实际完成值为 handler，不再执行它。`val(handler)` 仍直接保留普通函数值。
- State 保留当前原始 Source。拥有 State 的内部设施可通过 [state-source.ts](./state-source.ts) 读取该来源。例如，受控 Props 可以区分显式声明的 `undefined` 和当前读得 `undefined` 的 State。此 accessor 仅供内部使用。
- `state(source, mapper)` 接收普通来源或已有 State，返回独立的映射节点；对象第二参数支持 `{ map, defaultValue }`。mapper 在 `untrack` 中执行，隐式读取只取当时值，mapper 返回的 State 或 Promise 继续沿同一读取链跟随。
- `state(base, mapper)` 通过 `createState(base, { map: mapper })` 创建节点。显式来源在创建时交接，mapper 按需且在 untrack 中运行，节点组装由 createState 内部完成。
- 从 State 继续派生时，mapper 在实际读取时执行。映射保留 mapper 交回的结果或 Promise 身份，再递归读取完成值。若 mapper 返回 U，派生节点类型为 `State<Val<U>>`，后继 mapper 接收完成值。Promise 兑现为 State 后继续跟随该视图的变化。完成值相等时沿用已有发布结果，消费者动作仍可去重。
- `val(source, defaultValue)` 递归取得完成值，只在结果为 `null` 或 `undefined` 时选用默认值。省略默认值则保留原值。函数默认值仅在选中时执行，其结果沿同一协议读取。

# 等待与失败

State 独立保存已经成功形成的 value，待办只记录未完成工作。实际读取顺序推进，成功步骤移除；遇到首个必须等待的异步阻挡就停，保留成功前缀和剩余待办。val 与节点调用同步交付当下完成值，首次尚无完成值时才传播 NotReady。Promise 未完成不能覆盖 value，后继相对更新不能绕过它。undefined、null、false、0 和空字符串均是有效完成值。错误继续传播，不能因已有值而吞错。

同一 PromiseLike 按身份复用原生读取端、完成值及失败。固定 Promise 的身份缓存随来源回收，首个消费者退出后其余消费者仍可读取。独立派生仍归自己的响应式作用域。首次尚无完成值时的等待及业务失败由最近的原生 `Loading` 或 `Errored` 边界处理；已有完成值时，正常等待保留它。裸 Promise 的等待与失败继续沿读取链传播，`val` 默认值不吞掉它们。浏览器示例见 [AsyncState](./AsyncState.example.tsx)。

# 来源观察与同步交付

函数来源在实际消费时接入原生 Memo。首次同步交付或初始 NotReady 后首次成功都属于同一请求，不额外发布新工作。同一工作等待恢复时只继续完成原工作；只有来源身份变化才登记新的来源工作。消费方实际读取该原生 accessor，等待与错误通过 Solid 的读取机制交接；组件构建期间的 untrack 读取也能在首次等待结束后继续。内部来源读取与切片均等待所选工作的完整结果；业务同步读取交付合法完成前缀，slice 不使用前缀回退。工作交接位于纯计算阶段，业务 createEffect 的动作阶段继续负责业务副作用。

# 节点切片与等待协议

State<T> 以 T 表达完成值，并接入 PromiseLike<T>。`slice(node)` 在调用栈中固定当前值和已经提交的整份剩余工作并开始实际消费，统一返回标准 Promise<T>。同一次返回的 Promise 等待捕获工作全部完成，已有 value 不意味着工作已经完成，不能提前以部分值结算。同步值、Promise、返回任一形态的计算函数使用相同接口；读取和计算失败通过 Promise 拒绝交付，slice 本身不向调用方同步抛出。

切片只固定入口 State 当时的工作。每项 State 来源任务和显式映射在首次推进时选中自身的来源工作，等待恢复继续推进它；函数来源只保留自身已经访问的未完成输入。尚未执行的分支不会被提前读取。切片不建立全图输入表、依赖快照或全局版本历史。

例如根来源 request 正在等待时，先 slice 再 set(7)，随后 request 完成为 3，本次切片得到 3，val(node) 读取 7。后续写入发布新队列，已经开始的切片继续消费此前选中的队列。切片和同步读取共享成功的队列结果，来源未更新时，slice 与随后 val 取得同一对象，成功步骤不重复计算。

例如从 1 连续登记 +1、返回待完成 Promise 的 updater 和 +1，第一次 val 得到成功前缀 2；此时 slice 仍 pending，Promise 完成为 10 后它才交付最终 11，成功前缀不会重放。任务持有的来源 State 通过 SourceReader 严格推进完整工作；用户计算函数中显式 val 始终只读取当前值。

val 保持同步读取契约，首次尚无完成值时沿原生边界传播 NotReady。State 的 then 只委托 `async/slice.ts`，直接调用 then 时切片。await node 和 Promise.resolve(node) 由 JavaScript 调用 then，切片时机是 then 真正执行时，不承诺在 Promise.resolve 的调用行立即固定来源。

标准 Promise 结算后保持结果，通过对象字段 `{ source: node }` 传递节点身份，再以 `state(promise, record => record.source)` 可以接回持续跟随。普通对象和数组不遍历属性，`state({ promise })` 保留 Promise 字段引用。

切片等待独立于短命调用方 owner，调用方退出不会取消已开始的标准 Promise。State 来源自身的作用域生命周期保持既有规则。Promise 输入识别与原生读取由 `async/promise-like.ts` 负责，mapper 的 untrack 与默认值顺序保持原契约。

方向与实施状态见 [State 兼容 Promise 协议记录](../../../docs/todo/261121_State兼容Promise协议.md)。
