# Typeable Plugin

`typeable` 为原生 `input`／`textarea` 提供文字输入接入：持有挂载节点，组合 [focusable](../focusable/focusable.spec.md) 的焦点状态与任务，统一取得输入后的文本并交付类型化事件。

`$headless?: boolean` 只控制 typeable 自己的外观选择，缺省 false，构建时固定，不接受 Source 或 State。内部 focusable 固定 `$headless: true`，只负责行为；typeable 自己决定是否复用原生编辑节点的共享焦点外观，不透传用户选项。外层 true 时既不贡献外观，也不清除用户或浏览器已有样式。

```tsx
const { plugin: typeable_ } = configPlugin(typeable, {
  onInput: text => save(text),
  onKeyDown: ({ event }) => {
    if (event.key === 'Enter') event.preventDefault()
  },
})
<Piv as="input" use={typeable_} />
```

默认节点类型为 `HTMLInputElement`；多行输入使用 `configPlugin(typeable<HTMLTextAreaElement>, options)`，回调中的 `element` 随之确定。调用者将能力交给相应原生节点，不在业务回调中重复转换元素类型或提取 `.value`。

共享轮廓使用浏览器 `:focus-visible`。文本输入的鼠标聚焦也可能需要编辑提示，因此不按鼠标输入统一隐藏；焦点 State 继续记录真实焦点，不等同于是否显示导航轮廓。

- `onInput(text, { element, event })` 取得事件发生时的原生文本。
- `onKeyDown({ element, event })` 使用可阻止默认行为的键盘监听，组件自行决定按键语义。
- `onFocus`／`onBlur` 沿用 focusable 的原生回调时序。
- `controller.element` 是挂载后立即可读的节点 State，卸载时清除对应节点；`focused`、`focus()`、`blur()` 复用同一份焦点能力。

值的来源同步、格式化、校验、草稿及提交策略仍归组件。NumberInput 用这些输入与焦点事实组合数字规则；TextArea 直接将输入文本交给自己的 `onInput`。本能力不新增 DOM 或组件身份，默认由 typeable 自己选择共享焦点外观；宿主组件自有样式仍按正常层叠接管。
