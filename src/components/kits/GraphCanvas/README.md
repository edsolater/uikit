# GraphCanvas

用 `GraphCanvas` 呈现带方向的节点关系。传入带稳定 `id` 的 `nodes`，用 `renderNode` 组合节点内容，边用 `edges` 的 `from` 和 `to` 指向节点。窄画布缩小节点的排版宽度，自动安排两列。

拖节点修改坐标，拖空白平移，滚轮或缩放按钮调整视图。可用 `onLayoutChange` 保存位置，在重新建立画布时由 `initialLayout` 恢复。持久关系与瞬时活动分开输入。每项 `pulses` 提供独立的 `id`、`from` 和 `to`，沿已有方向边播放一次。
