# Draggable Plugin

## 目标

`draggable` 使用 Pointer Events 建立页面内拖动。它拥有当前元素是否可拖、是否正在拖动、本次携带的 `payload`，以及原始元素的跟随位移；不依赖 `droppable` 才能成立。

```tsx
function Example() {
  const { plugin: draggable_, controller: { disable } } = configPlugin(draggable, { payload: weather })
  return (
    <>
      <Piv use={draggable({ payload: weather })}>Weather</Piv>
      <Piv
        use={draggable_}
        on={{ click: () => disable() }}
      >
        由 Controller 控制
      </Piv>
    </>
  )
}
```

配置调用在组件内完成并立即构建状态与 Controller；Pointer 拖动事务在元素接入时建立，节点退出时取消并释放资源。

开始拖动后，`draggable` 使用独立 `topLayer` 领域的命令式入口。Top Layer 建立原布局 Anchor，并维护来源 DOM 提升前的基础位置、border-box 尺寸和提升阴影；`draggable` 只在这个基础位置上使用 individual `translate` 跟随指针。source 的 DOM 父子关系、组件身份、Plugin、Controller 和状态都不迁移。

Top Layer 自动留下原位影子，这个影子同时就是 Anchor。它使用 source 的自然尺寸参与原布局，继续接受 Flex/Grid 的 grow、shrink 与 stretch，并以唯一 `anchor-name` 暴露当前 border box；提升后的 source 使用 `anchor-size()`取得尺寸。影子的 DOM、几何、视觉和生命周期全部由 Top Layer 管理，Drag 不认识其内部结构。

source 位于 Top Layer，Anchor 留在普通页面层；二者不再依靠 `z-index` 跨 stacking context 比较层级。`anchor-size()`只负责尺寸，不使用 `anchor()`持续绑定位置，因此滚动原容器时 Anchor 随布局移动，source 仍留在指针所在的视口坐标。一次会话按照 `start → moving → end / cancel` 推进。

拖动期间 `topLayer` 独占 Anchor、基础几何、Popover 状态和提升阴影，`draggable` 独占 individual `translate`。原始节点的水平和垂直位移由指针事务同步写入 `drag-x` 和 `drag-y`，结束时退出本次 Top Layer 事务并清除位移。原有 `transform`、`rotate` 和 `scale` 不会被覆盖。来源元素已经使用 `popover` 或 `translate` 时拒绝开始拖动。

## Options

- `payload`：当前页面内携带的数据包。
- `disabled`：初始是否禁止拖动。
- `activationDistance`：指针移动多少 CSS px 后开始拖动，默认 0；元素同时承担点击时，由业务按实际操作精度设置。
- `activationJump`：激活时是否承接按下后累计的完整位移，默认 `true`。设为 `false` 时，`activationDistance` 只用于识别 Drag，source 从越过阈值后的剩余位移开始移动。

```tsx
<Piv
  use={draggable({
    payload: weather,
    activationDistance: 6,
    activationJump: false,
  })}
>
  Weather
</Piv>
```

## Controller

- `enabled`：当前是否允许开始拖动。
- `dragging`：当前元素是否已越过激活距离并进入拖动阶段。
- `enable()`、`disable()`：控制后续是否允许拖动；拖动中 disable 会立即取消。

## Example

[指针拖动示例](./examples/pointer-dragging.tsx) 验收原始 source 的跟手位移及 Top Layer 自动留下的原位影子。与接收端的组合及系统文件拖入见 [内部数据与文件接收示例](../droppable/examples/internal-and-file-drop.tsx)。

## 边界

- 组身份只由 `dragAndDrop` 组合调用在内部创建并注入，公开 `DraggableOptions` 不接受 `id`；独立调用时内部身份为 `undefined`。
- 不以原生 `draggable`、`dragstart`、`DataTransfer.setDragImage()` 或浏览器 ghost image 发起拖动；`dragstart` 监听只负责取消图片、链接等后代可能触发的原生 ghost drag。
- 不创建或管理原位影子；影子 Anchor 是 Top Layer 提升事务的一部分。
- 不把 source 搬到 `body` 或 Portal；Popover API 只把原 source 的渲染 box 提升到 Top Layer，从而越过祖先 `overflow` 和 stacking context。
- 不读取或维护 source 的基础位置、尺寸与提升阴影；这些由 Top Layer 提升事务负责。
- source 自身已经承担 Popover 时不开始拖动；第一版不让两个能力共享同一个 Popover 状态。
- 不判断放下后的业务结果。
- 不负责目标节点的接收逻辑。
- 不拥有 Top Layer 的影子 Anchor、进入、退出和恢复协议，只决定本次 Drag 何时使用它。
- 不实现排序插入位、before/after indicator 或集合写入；Top Layer Anchor 只表示提升前的原位置。
