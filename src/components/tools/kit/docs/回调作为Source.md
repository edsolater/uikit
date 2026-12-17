# 回调作为 Source 时怎样调用？

调用方仍可传普通函数。Kit 交给组件核心的是稳定的 State。函数身份和调用由 Foundation 处理，Kit 无需为每个回调另写转发函数。

```ts
// NumberInput 在输入发生时读取最新回调，保留原来的调用接收者。
val(props.onInput).call(props, text, valid)

// Checkbox 的可选回调先取当前值。
val(props.onChange)?.(checked)
```

即使调用方省略了 onChange，字段对象仍可存在。`props.onChange?.(checked)` 只检查这个对象，缺省时仍会尝试调用。显式取值保留原生可选调用语义。必填函数仍检查参数，调用立即执行一次，原样返回业务结果或抛出业务异常。

## 哪些操作需要知道当前值？

| 操作 | 何时读取和执行 |
| --- | --- |
| 保存 `const render = props.children` | 只保存节点。调用时才需要最新工厂 |
| `isCallable(render)` | 判断代理的原生调用能力，不读来源 |
| `isFunction(render)` | 按当前完成值的普通函数身份回答，允许读取，不执行业务函数 |
| `val(render)` | 取出当前值，不执行它 |
| `render(item, index)` | 取出当前工厂并调用，直接交付结果 |

持有普通函数的 State 满足 `isFunction`，持有数字或带 FNKit 对象标记的可调用实体时不满足。判断 State 身份用 `isState`。普通 Promise 仍需经 State 接入才能这样调用。

## 调用和订阅各自负责什么？

保存工厂后替换来源，下一次调用必须用新函数。已经创建的行是否更新，取决于渲染处有没有消费这项依赖。用 Loop 验收时要同时检查原有行和新增行。事件处理只在事件发生时执行，替换回调不能重放上次点击。

布尔判断、严格相等和可选调用遵循 JavaScript 自身的规则。需要具体值时在消费位置使用 `val`。只取初值时明确选择不追踪。函数式 children 的参数仍由[调用权](函数式children的调用权.md)决定。
