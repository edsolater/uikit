# 怎样使用 Plugin 的控制入口

每次在组件内调用插件创建函数，都会同步得到一份完整能力结果：`plugin` 交给 `is`，`controller` 直接使用。控制入口不需要额外的 `usePlugin`、组件 ref 注入或 Controller Receiver。

```tsx
function Example() {
  const { plugin: letClickable, controller: { focused, focus } } = clickable({ tabIndex: 0 })

  return (
    <>
      <Card is={letClickable}>信息</Card>
      <Text>{val(focused) ? '已聚焦' : '未聚焦'}</Text>
      <Button
        on={{
          click() {
            focus()
          },
        }}
      >
        聚焦
      </Button>
    </>
  )
}
```

事件回调可以在块体内发起操作。需要判断操作是否成功时，读取本次结果。

```ts
const didFocus = await focus().result
```

## Controller 完整，不等于节点已经就绪

Controller 的方法和状态在构建返回时已经存在，不使用 `Partial` 或可选调用来表达节点是否接入。`is` 只展开 Plugin 声明，不重建 Controller，也不会自动把这些成员挂到组件自身的 Controller。

```text
组件内调用 clickable(options)
  → 立即得到完整 controller
  → 节点接入后，domProxy 完成首次元素等待
  → 依赖 DOM 的命令才能对取得的元素执行
```

`clickable` 的 `focus`、`blur`、`click` 每次调用返回独立的 `TaskResult<boolean>`。任务会等待节点首次挂载，也可调用本次结果的 `cancel()` 结束等待。

## 状态、命令与节点资源各自负责

纯状态方法按其自身契约执行；依赖 DOM 的方法按目标和操作的就绪条件执行。资源的建立与清理由实际声明、工具和所属作用域负责，不能从 Controller 对象仍然存在推断其资源仍在运行。

节点退出、`if` 重建或目标更换，不会重新运行同一次能力构建的 core；当前缓存首次 DOM 的代理也不会因此自动指向新对象。因此不能把“Controller 稳定”写成“节点随意更换后全部命令仍然正确”。

多个节点需要独立状态时分别调用插件创建函数；联合能力的角色从组合结果中分别取得 Controller：

```ts
const {
  plugins: {
    draggable: { controller: { disable } },
    droppable: { controller: { enable } },
  },
} = dragAndDrop({
  draggable: { payload: item },
  droppable: { onDrop: receive },
})

disable()
enable()
```

不需要控制时直接写 `is={clickable(options)}`。父 Plugin 也可以通过 `child.controller` 使用子能力，组件自身的 ref 继续只承担组件原有的控制协议。

## Popover 分开返回节点能力与控制入口

组合工具统一返回 `{ plugins, controller }`，Popover 直接声明两端 core，通过工具第二参数的 controller 回调补充本领域快捷操作。`plugins` 包含两端原始能力结果，`controller` 包含两端完整 Controller，并提供常用操作的直接引用：

```tsx
const { plugins: popoverPlugins, controller: popoverController } = createPopoverPlugins()
const { trigger: { plugin: letPopoverTrigger }, body: { plugin: letPopoverBody } } = popoverPlugins
const { trigger: triggerController, body: bodyController } = popoverController

<><Button is={letPopoverTrigger}>打开</Button><Card is={letPopoverBody}>正文</Card></>

popoverController.showPopover === triggerController.showPopover // true
popoverController.hidePopover === bodyController.hidePopover   // true
popoverController.togglePopover === triggerController.togglePopover // true
```

两端和整体入口的 `isOpen` 是同一个 State。快捷方法只复用已有函数，不包装转发；两端能力结果仍保留各自的 `plugin` 与 `controller`，整体入口只是直接引用同一个 Controller。组合的角色能力结果与 Controller 由工具统一汇集；Popover 不重复汇集。单元能力仍按原协议返回自身的 `{ plugin, controller }`。配置按 `trigger`、`body` 传入，见 [Popover SPEC](../../src/components/plugins/kits/Popover/SPEC.md)。

## 尚未实现的能力

- [if 显隐复用 DOM](../todo/261107_if显隐复用DOM.md)：显隐时复用同一元素尚未实现，当前不能假定已经做到。
