# 第五问：两个实例传入同一份 State，哪些对象是共享的？

**设计已确认，尚未实现。** 两个实例各有自己的[字段对象](本地State的创建时机.md)。当调用方把同一个可写 State 传给它们时，共享的是两个代理内部的目标（target）。

## 共享同一份标题

假设调用方创建了 `title = createState('苹果')`，把它传给 A、B 两个实例的可控字段 `title`，页面另有一处直接显示这份标题。下游只按普通 State 使用这两个字段。

```ts
const a = controllerA.props('title')
const b = controllerB.props('title')

a === controllerA.props('title') // true
b === controllerB.props('title') // true
a === b                          // false
a === title                      // false
b === title                      // false
```

Kit 内部的对象关系如下。图中的 target 仅说明转接关系，下游无需访问它。

```text
实例 A 的字段对象 a（Proxy A）── target ──┐
                                        ├── 同一个 title（State）
实例 B 的字段对象 b（Proxy B）── target ──┘
```

1. 初始值为「苹果」，三处都显示「苹果」。
2. 调用 `a.set('香蕉')`，Proxy A 把这次写入转接给 `title`。三处都显示「香蕉」。
3. 调用 `b.set('西瓜')`，Proxy B 把写入转接给同一个 `title`。三处都显示「西瓜」。
4. 再次查询两个字段，仍分别得到 `a` 和 `b`。调用方持有的 `title` 也始终是原对象。

如果业务上只想修改第一个组件的标题，调用方应为它提供独立的状态。是否共享由业务作者决定。Kit 保留共享带来的影响。

## 适用范围与当前差距

[字段写入权限](Controller的写入权限.md)仍然有效。即使传入可写 State，`only-through-prop` 字段也必须拒绝 Controller 写入。对于自身没有写入能力的普通 Source，见[本地 State 的创建时机](本地State的创建时机.md)。

当前 [`getLocalState`](../../propDefinition.ts#L184) 会另建本地 State。[现有测试](../../propDefinition.test.ts#L254) 中，Controller 把值从 1 写成 7 后，原 State 仍为 1。按已确认的设计，原 State 此时应为 7。验收时要同时检查原 State 和其他消费者，只检查发起写入的组件无法发现这项差异。
