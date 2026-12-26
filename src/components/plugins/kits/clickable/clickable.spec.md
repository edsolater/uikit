# Clickable Plugin

设置 `preventReentry: true` 时，第一次激活立即调用 `onClick`，回调交付的 Promise 完成前忽略同一实例的重复激活。成功或失败均释放。默认关闭。需要等待异步动作时，直接返回 Promise。

## 目标

`clickable` 为一个 Piv 提供 hover、focus、pressed 和键盘点击能力，不创建独立 DOM。它默认为自身或后代的可见焦点选择共享导航轮廓，普通鼠标 focus 不触发该轮廓；宿主组件仍拥有自己的外观差异。

`$headless?: boolean` 只控制 clickable 自己的外观选择，缺省 false，构建时固定，不接受 Source 或 State。true 时不贡献外观，也不清除用户或浏览器样式。内部 focusable 固定 `$headless: true`，负责原有状态与任务；clickable 自己选择是否接入现有焦点样式，不向内层透传用户配置。

## 调用方式

```tsx
function Example() {
  const { plugin: clickable_, controller: { focus } } = configPlugin(clickable, { tabIndex: 0 })
  return (
    <>
      <Piv use={clickable()} />
      <Card use={clickable_}>信息</Card>
      <Button on={{ click: () => focus() }}>聚焦</Button>
    </>
  )
}
```

在组件内调用 `configPlugin(clickable)` 构建状态与 Controller。能力对象可交给 `use`，通过 `controller` 调用操作。

## Controller

- 状态面板：`hovered`、`focused`、`pressed`。
- 每个操作都是 Task，每次调用返回独立的 `TaskResult`。
- `focus()`、`blur()`、`click()` 返回 `TaskResult<boolean>`。例如，`await controller.focus().result` 表示是否实际聚焦。原生禁用的控件点击返回 `false`。
- DOM 操作等待首次挂载。同一 Controller 始终指向首次接入的节点。作用域先释放时，操作值为 `false`。
- `focus()`、`blur()` 在节点挂载后更新 `focused`，并执行对应的原生焦点操作。
- `hover()`、`unhover()`、`toggleHover()`、`resetHover()`、`press()`、`release()` 改变状态，返回 `TaskResult<void>`。
- clickable 内部组合 hoverable 与 [focusable](../focusable/focusable.spec.md)，通过 `use` 提交声明并直接复用各自的状态与焦点任务；不同 clickable 不共享交互状态。焦点使用 `focusin`／`focusout`，保留后代获得与离开焦点时的通知。

## 验证

- 单元测试验证 Controller、options 与实例隔离。
- 浏览器测试验证真实焦点、PointerEvent、键盘触发和直接结果调用方式。
