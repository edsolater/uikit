# Controller 可以写入哪些字段？

**业务字段统一可写。** 组件作者在 Props 中声明字段和值域，Kit 负责把指令交给本实例的字段 State。写入只针对[本层输入](Controller的输入边界.md)。如果输入是可写 State，字段 State 把写入交给它。普通值和省略的字段在首次写入时才接入本地状态。

## 替换函数

State 把传给 set 的函数当作更新函数。替换回调或内容工厂时，用更新函数返回新的函数。

```ts
controller.props('onInput').set(() => nextCallback)
```

[NumberInput](../../../kits/NumberInput/Component.browser.test.tsx) 的同一个输入框会在下次输入时调用新回调。[Loop](../../../kits/Loop/Component.browser.test.tsx) 和 [Tabs](../../../kits/Tabs/Component.browser.test.tsx) 的内容工厂也支持替换。工厂接收哪些参数由[调用方职责](函数式children的调用权.md)决定。

## Kit 交付实例的 ref

[Kit](../kit.ts) 在登记和交付实例时读取 `ref` 的当前接收器。上游换接引用时，Kit 交付已有实例。调用 `controller.props('ref').set(...)` 会在执行时抛出带字段名的 TypeError。组件传给原生节点的 `domRef` 另由 Piv 消费，引用替换和清理由 Piv 管理。

[ControllerProps](../../createPropsController.ts) 保留字段名和值类型的推断。公共字段的特殊规则由运行时执行，见[声明式输入与指令式操作](../../../../../docs/guide/类型设计.md#声明式输入与指令式操作)。
