# 研究 Kit 的所有 Props 能否统一作为 Source

**[重构计划](../plans/261217_Kit保留业务推断并简化组件声明.md)已接入业务组件，业务字段表入口已移除。** 包括 `children` 在内的业务输入统一作为来源交付。组件核心通过稳定的 State 消费，回调按声明的 Source 取值，见[回调作为 Source](../../src/components/tools/kit/docs/回调作为Source.md)。

重点检查 `children`。普通 JSX 应在实际渲染位置创建，Kit 通用函数式子内容应收到实例 Controller。[Loop](../../src/components/kits/Loop/Loop.prop.ts) 的内容工厂要收到条目和索引，[Tabs](../../src/components/kits/Tabs/Tabs.prop.ts) 的内容工厂要收到选项值。读取 Source 时不能误把这些业务函数当成取值函数调用。

## 当前边界

Kit 内部的 `commonFields` 组合 Piv、结构查看和 Kit 自有的公共规则。业务输入与子内容统一按来源交付，组件只需在 Props 中声明字段。业务字段可通过 Controller 写入。Kit 的 `ref` 仍由上游提供。

只有所有 Props 都能统一作为 Source 使用，包括上述各种 `children`，才不再需要 `propDefinition`。只要还有一个字段需要特殊的读取模式，就继续[逐字段声明读取模式](../../src/components/tools/kit/docs/业务字段的读取模式.md)。统一读取方式不意味着所有字段都允许 Controller 写入。

## 首次浏览器对照

函数可以作为 Source 的完成值传递。Loop 式组件关闭通用回调后，在消费处取出函数并传入条目，可以正常显示内容。异步来源、普通 JSX 的延迟创建和缺省分组的样例也通过。

首次实验中，直接把模式统一改成 `source` 仍有两个反例。原本只能由上游提供的函数可以被替换。原本不跟踪的值也开始触发更新。当时另有两处独立差距，缺席字段首次写入会抛错，两个实例传入同一个 State 时，写入只改变了发起操作的实例。业务函数现在允许替换。其余行为由消费端取值和[实例字段代理](../../src/components/tools/kit/docs/本地State的创建时机.md)分别处理。
