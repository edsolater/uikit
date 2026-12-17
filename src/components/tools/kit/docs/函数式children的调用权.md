# 函数式 children 由谁调用？

**默认由 Kit 传入当前实例的 Controller。组件可以在构造时关闭这项行为，自己决定怎样调用函数。** 这是组件定义的决定。使用组件的人只需按它的业务签名写内容。

| 调用 | 谁调用函数 | 回调收到什么 |
| --- | --- | --- |
| `<Field>{field => field.id}</Field>` | Kit | 当前 Field 的 Controller |
| `<Loop each={users}>{user => user.name}</Loop>` | Loop 的条目渲染逻辑 | 当前条目和索引访问器 |
| Tabs 的内容工厂 | Tabs | 当前选项值 |

## 构造时只表达一次选择

传入自有字段表时，使用 **`controllerChildren: false`** 交给组件调用。省略时启用通用 Controller 回调。即使自有表把 children 声明为 `only-through-prop`，也需要明确关闭通用回调。

```tsx
export const Loop = kit(
  {
    name: 'Loop',
    controllerChildren: false,
    propDefinition: loopOwnPropDefinition,
  },
  <Item,>(props: LoopProps<Item>) => {
    // Loop 在渲染每个条目时才调用内容工厂。
    // 此处省略既有列表实现。
  },
)
```

示例展示重构期间的声明形状。关闭后 Kit 不取出函数试调用，也不向它传入 Controller。普通 JSX 仍在实际渲染位置创建。`ref`、Controller、上下文和其他字段照常工作。业务工厂本身不触发实例登记。直接提供通用 Controller 回调或有效 `ref` 时沿用原登记规则，卸载时清理。

## 类型和运行时要作出同一个选择

默认路径保留普通内容和精确的 Controller 回调。关闭时直接沿用组件声明的 `children`，包括必填性、参数和返回值。Loop 不能额外接受以 Controller 为参数的回调。组件作者只写一次 `(item, index)` 的业务签名，选项无需重复描述参数类型。

一个只用第一个参数的 Loop 回调与 Field 回调长得一样。运行时无法从形参个数区分两者，TypeScript 的参数类型也不会随函数进入浏览器。显式选项补的是这个运行时事实。 若业务工厂漏掉关闭选项，类型可能仍接受该调用。应像 [Loop 的浏览器测试](../../../kits/Loop/Loop.browser.test.tsx) 那样核对实际参数和登记数量。

兼容期内，[kit()](../kit.ts) 对含 ref 的完整表保留缺省判断。旧定义省略选项且声明 `children: 'only-through-prop'` 时，继续跳过通用回调。新写业务工厂参见 [Loop](../../../kits/Loop/Loop.tsx) 和 [Tabs](../../../kits/Tabs/Tabs.tsx)，均使用自有表。关闭通用回调不改变写入权限，也不要求取消[字段表](业务字段的读取模式.md)。
