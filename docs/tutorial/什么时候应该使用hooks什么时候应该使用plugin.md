# 什么时候使用 Hook，什么时候使用 Plugin

先判断要表达的是界面节点、组件逻辑，还是已有节点的能力：

| 形式   | 承担什么                                               | 典型情境                                                 |
| ------ | ------------------------------------------------------ | -------------------------------------------------------- |
| 组件   | 承担界面中的节点身份，组织内容与层次。                 | Card 承载一份信息，Button 表达一个操作入口。             |
| Hook   | 在组件作用域中组织状态、计算或共享逻辑。               | 多处使用同一份状态，或组合一段不直接注入节点声明的逻辑。 |
| Plugin | 描述宿主节点自身具有什么功能，通过 `use` 给它增加能力。 | 这个 Card 可点击、可拖动，或附有 Tooltip 说明。          |

Plugin 不作为业务内容提供商。业务内容仍由调用者写在组件层次中：

```tsx
<Card use={clickable({ tabIndex: 0 })}>
  <Text>卡片自己的业务内容</Text>
</Card>
```

这里的界面节点是 Card、Text；clickable 描述 Card 的能力，不另占一个业务界面节点。实现能力时可以使用附属 DOM 或结构，例如 Tooltip 的浮层；这不意味着 Plugin 要替调用者承载业务内容。

## 先定义能力，再在组件中构建

下面省略 import；`createInactivePlugin` 与 `PluginCoreContext` 对应 [Plugin 构建工具](../../src/components/plugins/tools/createInactivePlugin.ts)。

```tsx
interface HighlightOptions {
  color: string
}

// 模块级定义：返回插件创建函数，不运行 pluginCore。
const highlight = createInactivePlugin({
  name: 'highlight',
  pluginCore({
    pluginOptions: options,
    addProps,
    domProxy,
  }: PluginCoreContext<HighlightOptions>) {
    addProps({ style: { color: options.color } })
    return { focus: () => domProxy.focus() }
  },
})

function Example() {
  // 组件内调用：立即运行一次 pluginCore，得到完整能力结果。
  const { plugin: highlight_ } = configPlugin(highlight, { color: 'red' })
  return <Card use={highlight_}>需要高亮的信息</Card>
}
```

完整过程是：

```text
createInactivePlugin({ name, pluginCore })
  → 插件创建函数
  → 组件内调用 configPlugin(highlight, options)，执行一次 pluginCore
  → 同步得到 { plugin, controller }
  → use 展开 plugin 中已构建的声明，不重跑 pluginCore
```

定义可以放在模块顶层。在组件作用域中用 `configPlugin` 配置插件，仅在 JSX 的 `use` 属性里可以直接调用插件。`addProps` 提交统一的 ShadowProps，样式、事件和子能力优先用声明表达。需要 DOM 操作时使用缓存的 `domProxy`，不必在每个能力中另存元素引用。

## use 接受什么

`use` 接受 Plugin 本身，或者 `plugin` 字段为有效 Plugin 的对象。能力结果 `{ plugin, controller }` 正好属于后一种形式：

```tsx
<Card use={highlight_}>信息</Card>

// 在 JSX 的 use 属性里可以直接配置。
<Card use={highlight({ color: 'red' })}>信息</Card>
// use={highlight} 不是有效 Plugin 输入。
```

需要各节点拥有独立状态和控制入口时，分别调用 `configPlugin`。
保存已配置的 Plugin 时使用 `_` 后缀；入口命名与结果解构见 [Plugin 命名习惯](../guide/Plugin命名习惯.md)。

同一个节点需要多个能力时，使用数组：

```tsx
<Card use={[clickable(), tabularNum()]}>可点击并使用等宽数字</Card>
```

## 多个节点需要配合时，定义组合能力

单元描述各节点自己的能力；[createInactivePlugins](../../src/components/plugins/tools/createInactivePlugins.ts) 将多个单元 pluginCore 组织成一次联合构建，内部仍逐项复用 `createInactivePlugin`。

```tsx
const dragAndDrop = createInactivePlugins({
  draggable: { name: 'draggable', pluginCore: draggablePluginCore },
  droppable: { name: 'droppable', pluginCore: droppablePluginCore },
})

function Transfer() {
  const {
    plugins: {
      draggable: { plugin: draggable_ },
      droppable: { plugin: droppable_ },
    },
  } = configPlugin(dragAndDrop, {
    draggable: { payload: '一份材料' },
    droppable: { onDrop: context => 接收材料(context) },
  })

  return (
    <>
      <Card use={draggable_}>拖动材料</Card>
      <Card use={droppable_}>接收材料</Card>
    </>
  )
}
```

组合定义可以放模块顶层；组合调用在组件内完成。组合返回 `{ plugins, controller }`；`plugins.draggable`、`plugins.droppable` 保留各自完整的能力结果，交给 `use` 时不再调用。`controller.draggable`、`controller.droppable` 直接引用对应能力结果的 Controller。角色集合 `plugins` 本身不交给 `use`。

同一次 `configPlugin` 配置的角色共享一份内部身份，不同调用各自隔离。无需传 `id` 或使用 Scope。

## 能力可以继续组合能力

父 pluginCore 可以构建子能力，将子能力的声明交回同一条 `use` 解析链，并直接使用它的 Controller：

```ts
const { plugin: hoverable_, controller: { hovered } } = configPlugin(hoverable)
addProps({ use: hoverable_ })
```

`domProxy` 支持首次节点的异步取得，但不自动保证节点已接入文档或操作成功。Controller、资源清理及当前边界见[怎样使用 Plugin 的控制入口](外部获取plugin内部状态并使用.md)；后续能力仍按对应 TODO 推进，不作为当前已成立的保证。
