# Block

Block 表达一片独立区域，让阅读代码和组件结构的人先认出区域用途，再理解其中的内容。

```tsx
<Block label="候选分页" if={hasPagination}>
  <Flow>
    <Button>上一页</Button>
    <Text>当前页码</Text>
    <Button>下一页</Button>
  </Flow>
</Block>
```

## 输入与边界

- `label` 必填，紧随组件名，说明这片区域是什么。
- `if` 可选，放在 `label` 后。省略时显示；显式空条件或 `false` 时隐藏。
- `children` 是区域中的相关内容。

一个内容块最多拥有一个 Heading。独立的嵌套 Block 可以有自己的 Heading，该标题只归属子块。

Block 不接受 `onClick`、`on`、`htmlProps`、`as`、`ref`、`style` 或布局属性。节点交互由 Button、Input 等真正承担操作的组件负责；排列由 Flow、Grid 等布局组件负责。

## 真实边界

Block 是带组件身份标记的轻量 Piv 包装，只建立一个真实的 `div[role=group]`。label 用于该组的无障碍名称及组件结构查看，不自动生成可见标题。

存在条件直接沿用 Piv `if`：首次成立前不创建真实区域及子内容；成立后清空条件，将原节点移出文档；再次成立复用同一节点及其子内容；整个 Block 卸载时释放资源。

默认使用 `margin-trim: block` 和 `isolation: isolate` 收住区域边界；`position: relative` 让区域成为内部绝对定位的参照，同时保留自身在正常文档流中的占位。不设置默认 padding、gap、尺寸或背景；CSS container 类型及 content-visibility 策略尚未定义，不在这一版隐式启用。
