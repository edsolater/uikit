# Focusable Plugin

`focusable` 为节点持有独立的焦点状态和真实 DOM 焦点操作，并在浏览器判定需要可见焦点时提供导航轮廓。它不添加 `tabIndex` 或点击语义。配置在组件内执行，结果交给节点的 `use`。

```tsx
const { plugin: focusable_, controller: { focus } } = configPlugin(focusable, { onBlur: () => saveDraft() })
<Piv as="input" use={focusable_} />
await focus().result
```

`controller.focused` 是当前焦点 State。`focus()`、`blur()` 返回独立 TaskResult，等待节点首次挂载后再执行真实 DOM 操作；节点已经释放时返回 `false`，沿用 [DOM 任务](../../tools/taskDOMReady.ts) 契约。

原生 `focus` 先将状态设为 `true`，再通知 `onFocus`；原生 `blur` 先通知 `onBlur`，再将状态设为 `false`，使编辑业务在退出编辑状态之前完成提交和清理。主动调用 `focus()`、`blur()` 则先请求对应状态再调用 DOM 方法，保留 clickable 原有任务行为。

默认只监听节点自身的 `focus`／`blur`。`includeChildren: true` 使用 `focusin`／`focusout` 感知后代焦点，供 clickable 这样的容器能力复用；每次事件仍按原生顺序交付，不合并跨节点的焦点转移。

`initialFocused` 只指定初始状态，不自动移动真实焦点。每次构建持有独立状态、任务和节点接入。

## 默认外观与 $headless

默认轮廓由相邻 `focusable.style.ts` 定义，使用现有品牌色、边框宽度和间距材料，放在 `use` 层；组件自有外观可以通过正常层叠接管。插件不改宿主边框、背景或 box-shadow。

导航轮廓使用 `:focus-visible`，鼠标点击非文本按钮或卡片即使获得真实焦点，也不因此画圈。`includeChildren: true` 的外观在自身匹配 `:focus-visible` 或存在匹配后代时提示，使用 `:has(:focus-visible)`，不能因任意 `:focus-within` 画圈。轮廓和外移距离使用同一条件，强制颜色模式使用系统高亮色。

焦点状态与导航提示是两回事：原事件仍感知所有真实焦点，Task 成功只表示 DOM 操作成功，不保证出现轮廓。文本输入的编辑提示继续由浏览器决定，鼠标点击编辑节点也可能匹配 `:focus-visible`；组件自有边框编辑状态保持不变。

样式不读取 `data-focused`。初始状态为 true 或失败的 focus 任务不能让没有真实焦点的节点画出聚焦轮廓；业务状态与任务的既有通知时序保持不变。

```tsx
const { plugin: headlessFocusable_ } = configPlugin(focusable, { $headless: true })
<Piv as="input" use={headlessFocusable_} />
```

`$headless?: boolean` 是本 Plugin 自己的外观配置，缺省 false，在构建时固定，不接受 Source 或 State。true 时不提交自身外观标记，保留同一份状态、事件与 Task；既不设置轮廓，也不清除用户或浏览器已有的轮廓，不改变导航顺序。模块静态登记的规则不匹配该节点。旧 `headless` 字段不再支持。

`data-focusable-appearance="self"` 或 `"within"` 只表达共享外观的接入和范围，不冒充内部 Plugin 身份。clickable 和 typeable 的内部 focusable 固定 `$headless: true`，只复用行为；外层分别自行选择后代焦点和原生编辑节点的外观，不向内部透传用户选项，也不复制 CSS。用户只配置最外层 Plugin 自己的 `$headless`。

Button 自有 `uikit` 层焦点样式继续接管。SelectInput 在触发容器上组合后代焦点，使用实线轮廓替代原私有软阴影，边框颜色继续由组件拥有；NumberInput 沿 typeable 的原生 editor 复用轮廓，根边框与调值填充保持自己的职责。

实际场景见 [焦点反馈示例](examples/focus-feedback.tsx)。
