# dragGesture

`dragGesture` 作为 Piv 插件识别节点上的主指针拖动。`onStart`、`onMove` 和 `onEnd` 交付节点、指针事件及从原始按下点累计的位移，调用方决定如何消费。

- `activationDistance` 默认 4 CSS 像素。任一方向达到阈值后才取得指针捕获，短按和阈值前的动作保留浏览器默认行为。
- `canStart` 在按下时决定是否接受候选。浏览器内部控件先取得指针捕获时，候选让出本次指针。
- 正常松手调用 `onEnd`。指针取消、丢失捕获、卸载或 `controller.cancel()` 结束手势，并在已激活时调用 `onCancel`。
