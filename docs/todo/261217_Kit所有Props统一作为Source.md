# 研究 Kit 的所有 Props 能否统一作为 Source

**已进入[重构计划](../plans/261217_Kit保留业务推断并简化组件声明.md)，尚未完成。** 包括 `children` 在内的业务输入统一作为来源交付。组件核心通过稳定的 State 消费，必填回调直接调用，可选回调先取值，见[回调作为 Source](../../src/components/tools/kit/docs/回调作为Source.md)。

重点检查 `children`。普通 JSX 应在实际渲染位置创建，Kit 通用函数式子内容应收到实例 Controller。[Loop](../../src/components/kits/Loop/Loop.prop.ts) 的内容工厂要收到条目和索引，[Tabs](../../src/components/kits/Tabs/Tabs.prop.ts) 的内容工厂要收到选项值。读取 Source 时不能误把这些业务函数当成取值函数调用。

## 何时可以取消 propDefinition

[函数式 children 的调用权](../../src/components/tools/kit/docs/函数式children的调用权.md) 已有独立设计。由组件决定谁调用函数，仍须验证函数作为 Source 时怎样交付、何时读取以及写入限制如何识别。验证和停止条件见[Kit 重构计划](../plans/261217_Kit保留业务推断并简化组件声明.md)。

只有所有 Props 都能统一作为 Source 使用，包括上述各种 `children`，才不再需要 `propDefinition`。只要还有一个字段需要特殊的读取模式，就继续[逐字段声明读取模式](../../src/components/tools/kit/docs/业务字段的读取模式.md)。统一读取方式不意味着所有字段都允许 Controller 写入。

## 首次浏览器对照

函数可以作为 Source 的完成值传递。Loop 式组件关闭通用回调后，在消费处取出函数并传入条目，可以正常显示内容。异步来源、普通 JSX 的延迟创建和缺省分组的样例也通过。

直接把模式统一改成 `source` 仍有两个反例。原本只能由上游提供的函数可以被替换。原本不跟踪的值也开始触发更新。当前实现还有两处独立差距，缺席字段首次写入会抛错，两个实例传入同一个 State 时，写入只改变了发起操作的实例。继续保留字段表。后续实现轻量包装时须重新验证上述行为。
