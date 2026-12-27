# GraphCanvas · 呈现可交互的有向节点图

[组件实现](./GraphCanvas.tsx) · [输入声明](./GraphCanvas.prop.ts)

## Command

| 调用或地址 | 作用 |
| --- | --- |
| `runCommand('GraphCanvas.layoutChange', [layout])` | 提供 `onLayoutChange` 后可用，直接调用回调 |

通用入口 `GraphCanvas.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `label` 必填 | `string` | 画布名称 |
| `nodes` 必填 | `readonly Node[]` | 由唯一 ID 标识的节点 |
| `edges` | `readonly GraphCanvasEdge[]` | 指定起点和终点的有向边 |
| `pulses` | `readonly GraphCanvasPulse[]` | 沿指定边显示的脉冲 |
| `emptyText` | `string` | 没有节点时显示的文字 |
| `initialLayout` | `GraphCanvasLayout` | 只在实例建立时读取。 |
| `renderNode` 必填 | `(node: Accessor<Node>) => JSX.Element` | 节点内容可随同一 ID 的数据变化而更新。 |
| `onLayoutChange` | `((layout: GraphCanvasLayout) => void)` | 拖动结束、缩放或适配画布后交付位置。 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

[样式内部使用](./GraphCanvas.style.ts)的 Token 有 `graphDragging`、`graphTransform`、`graphX`、`graphY`。

用 `GraphCanvas` 呈现带方向的节点关系。传入带稳定 `id` 的 `nodes`，用 `renderNode` 组合节点内容，边用 `edges` 的 `from` 和 `to` 指向节点。窄画布缩小节点的排版宽度，自动安排两列。

拖节点修改坐标，拖空白平移，滚轮或缩放按钮调整视图。可用 `onLayoutChange` 保存位置，在重新建立画布时由 `initialLayout` 恢复。持久关系与瞬时活动分开输入。每项 `pulses` 提供独立的 `id`、`from` 和 `to`，沿已有方向边播放一次。
