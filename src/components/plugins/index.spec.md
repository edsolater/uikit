# Plugins

按用途查找公开入口，见 [Plugin 能力索引](../../../docs/reference/PluginIndex.md)。入口和配置结果的命名见 [Plugin 命名习惯](../../../docs/guide/Plugin命名习惯.md)。

Plugin 为已有节点声明交互、结构或样式能力。定义入口、公开类型、配置示例、`use` 接入与节点生命周期见 [Plugin 使用参考](../../../docs/reference/Plugin.md)。

`dragAndDrop` 的拖动与接收角色按同次构建的身份协作。页面内拖放使用 Pointer Events，浏览器外部材料由 droppable 接收。拖放实现和示例归 `kits/dragAndDrop`。

[focusable](kits/focusable/focusable.spec.md) 持有焦点状态与真实焦点任务，共享导航提示由浏览器 `:focus-visible` 决定。[clickable](kits/clickable/clickable.spec.md) 和 [typeable](kits/typeable/typeable.spec.md) 固定以无外观方式组合内部焦点行为，再各自选择共享外观。三者各自拥有构建时普通布尔 `$headless` 开关，不接受动态来源，也不逐层透传。组件通过 `use` 组合这些能力，保留自己的格式化、校验、提交和外观差异，避免在 JSX 内重复接线。

[dragGesture](kits/dragGesture/dragGesture.spec.md) 在节点上识别拖动手势，向调用方交付指针位移和起止事件。

## 浮层能力

### Popover

`configPlugin(popover, options)` 返回 `{ plugins, controller }`。`plugins.trigger` 和 `plugins.body` 分别交给实际 Button、Card 等节点。`controller` 提供两端完整 Controller 与常用显隐操作的直接引用。Popover 负责显隐、关联、原生状态和事件以及功能定位。宿主继续拥有内容、布局、绘制和组件 Marker。

### Tooltip

`configPlugin(tooltip, { content, $anchorPosition, $anchorGap })` 提供单个宿主能力。内部一次构建 Popover 两端及单一 Piv 正文，复用显隐、定位与打开状态。触发端关闭按钮关联语义，正文关闭自动聚焦。Tooltip 自己负责 `aria-describedby`、阅读事件、150ms 离开计时和提示材料。

位置和间距由 `$anchorPosition` 与 `$anchorGap` 指定，默认分别为 `top` 和 `md`。通过 `withDefault(source, fallback)` 直接取静态值、等异步值完成或跟随动态来源。只有 `null` 和 `undefined` 采用默认值。

动态内容保留数字 0。清空会关闭浮层、清理计时并移除正文，内容恢复时复用同一个正文节点。异步接入见 [Plugin 节点就绪](../../../docs/reference/Plugin.md#controller节点与清理)。
