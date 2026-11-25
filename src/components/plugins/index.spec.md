# Plugins

Plugin 为 Piv 节点声明交互或结构能力。`tools` 提供定义入口：`createInactivePlugin` 定义单个节点算法，`createInactivePlugins` 按名称组合多个算法。定义可以放模块顶层；每次在组件内调用返回的创建函数（例如 `clickable(options)`） 会运行一次 pluginCore，返回 `{ plugin, controller }`，其中 `plugin` 交给 `is`；组合调用返回 `{ plugins, controller }`，`plugins` 是角色结果集合，`plugins.role` 交给节点，`controller.role` 引用对应角色的完整 Controller，集合本身不交给 `is`。拖放相关能力及示例归 `kits/dragAndDrop`。

```tsx
function Example() {
  const { plugin: letClickable, controller: { focus } } = clickable({ onClick: save })
  return (
    <>
      <Piv is={hoverable()} />
      <Piv is={hoverable({ initialHovered: true })} />
      <Card is={letClickable}>信息</Card>
      <Button on={{ click: () => focus() }}>
        聚焦卡片
      </Button>
    </>
  )
}
```

能力结果返回时 Controller 已完整，节点接入与退出不使方法消失；依赖 DOM 的方法按各能力约定处理未接入状态。同一结果可以交给多个节点，各自按既有契约自然产生结果。Plugin 是带标识的 ShadowProps 容器，Piv 在创建前直接展开其中声明；节点可通过 `domProxy` 获取，也可使用 `domRef` 在元素接入时登记清理。

具名保存的已配置插件统一使用 `let` 前缀，例如 `letClickable`、`letTooltip`；这是变量名的一部分，仍可用 `const` 声明。入口命名与配置结果的区别、解构方式见 [Plugin 命名习惯](../../../docs/guide/Plugin命名习惯.md)。

当前能力包括 clickable、focusable、typeable、hoverable、topLayer、draggable、droppable、createPopoverPlugins、tooltip 和 tabularNum。`dragAndDrop` 返回可调用组合，每次调用在内部创建共享身份，同次组合的拖动与接收角色协作；公开配置不再要求 `id`。页面内拖放使用 Pointer Events，浏览器外部材料由 droppable 接收。

[focusable](kits/focusable/focusable.spec.md) 持有焦点状态与真实焦点任务；clickable 组合它感知后代焦点。[typeable](kits/typeable/typeable.spec.md) 组合焦点能力并持有原生输入节点，统一交付文本和类型化键盘事件。组件通过 `is` 组合这些原生交互能力，保留自己的格式化、校验和提交策略，避免在 JSX 内重复接线。

[dragGesture](kits/dragGesture/dragGesture.spec.md) 在节点上识别拖动手势，向调用方交付指针位移和起止事件。

`createPopoverPlugins(...)` 返回 `{ plugins, controller }`；`plugins` 的 trigger／body 是原始能力结果，分别交给实际 Button／Card 等节点，`controller` 提供两端完整 Controller 与常用显隐操作的直接引用。Popover 只声明显隐、关联、原生状态／事件和功能定位，不生成业务内容、布局或绘制，也不增加组件 Marker。`tooltip({ content, $anchorPosition, $anchorGap })` 是一元自身能力，调用者不接触两端；内部一次构建 createPopoverPlugins 与单一 Piv 正文，复用显隐、定位及原打开状态。触发端关闭按钮关联语义，正文关闭自动聚焦；Tooltip 自己声明 aria-describedby、阅读事件、150ms 离开计时与提示材料。位置默认 top，间距默认 md；位置／间距通过 withDefault(source, fallback) 表达默认值，内部复用 state 的 defaultValue 配置，为完成后的 null／undefined 提供默认值并保留响应更新。动态内容保留数字 0，清空时关闭、清计时并移除正文，重现复用同一节点，不再依赖旧 Surface、显隐工具或材料。异步接入的时序缺口见 [Task 与 result Plan](../../../../fnkit/docs/plans/261108_Task与Result执行.md)。
