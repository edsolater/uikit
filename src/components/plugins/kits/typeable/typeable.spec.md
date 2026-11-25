# Typeable Plugin

`typeable` 为原生 `input`／`textarea` 提供文字输入接入：持有挂载节点，组合 [focusable](../focusable/focusable.spec.md) 的焦点状态与任务，统一取得输入后的文本并交付类型化事件。

```tsx
const { plugin: letTypeable } = typeable({
  onInput: text => save(text),
  onKeyDown: ({ event }) => {
    if (event.key === 'Enter') event.preventDefault()
  },
})
<Piv as="input" is={letTypeable} />
```

默认节点类型为 `HTMLInputElement`；多行输入使用 `typeable<HTMLTextAreaElement>(...)`，回调中的 `element` 随之确定。调用者将能力交给相应原生节点，不在业务回调中重复转换元素类型或提取 `.value`。

- `onInput(text, { element, event })` 取得事件发生时的原生文本。
- `onKeyDown({ element, event })` 使用可阻止默认行为的键盘监听，组件自行决定按键语义。
- `onFocus`／`onBlur` 沿用 focusable 的原生回调时序。
- `controller.element` 是挂载后立即可读的节点 State，卸载时清除对应节点；`focused`、`focus()`、`blur()` 复用同一份焦点能力。

值的来源同步、格式化、校验、草稿及提交策略仍归组件。NumberInput 用这些输入与焦点事实组合数字规则；TextArea 直接将输入文本交给自己的 `onInput`。本能力不新增界面、样式或组件身份。
