# Focusable Plugin

`focusable` 为节点持有独立的焦点状态和真实 DOM 焦点操作，不添加 `tabIndex`、点击或样式规则。配置在组件内执行，结果交给节点的 `is`。

```tsx
const { plugin: letFocusable, controller: { focus } } = focusable({ onBlur: () => saveDraft() })
<Piv as="input" is={letFocusable} />
await focus().result
```

`controller.focused` 是当前焦点 State。`focus()`、`blur()` 返回独立 TaskResult，等待节点首次挂载后再执行真实 DOM 操作；节点已经释放时返回 `false`，沿用 [DOM 任务](../../tools/taskDOMReady.ts) 契约。

原生 `focus` 先将状态设为 `true`，再通知 `onFocus`；原生 `blur` 先通知 `onBlur`，再将状态设为 `false`，使编辑业务在退出编辑状态之前完成提交和清理。主动调用 `focus()`、`blur()` 则先请求对应状态再调用 DOM 方法，保留 clickable 原有任务行为。

默认只监听节点自身的 `focus`／`blur`。`includeChildren: true` 使用 `focusin`／`focusout` 感知后代焦点，供 clickable 这样的容器能力复用；每次事件仍按原生顺序交付，不合并跨节点的焦点转移。

`initialFocused` 只指定初始状态，不自动移动真实焦点。每次构建持有独立状态、任务和节点接入。
