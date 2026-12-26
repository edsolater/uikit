# Plugin 能力索引

从 `@edsolater/uikit` 按表中的入口名导入。点击名称可查看源码和类型。表中列出常用配置与控制能力，完整参数以源码为准。

组件逻辑和插件内部统一用 [`configPlugin`](../../src/components/plugins/tools/configPlugin.ts) 配置插件。`_` 后缀表示已配置。

- 单个插件写 `const navigation_ = configPlugin(navigation, { items })`，通过 `use={navigation_}` 接入。
- 组合插件写 `const { plugins: popover_ } = configPlugin(popover)`，将 `popover_.trigger` 和 `popover_.body` 分别交给对应宿主。
- 仅在 JSX 的 `use` 属性中可以直接写 `use={clickable()}`。

## 输入与导航

| 入口 | 需要完成的操作 | 常用配置或控制能力 |
| --- | --- | --- |
| [`hoverable`](../../src/components/plugins/kits/hoverable/hoverable.ts) | 感知指针悬停或主动改变悬停状态 | `hovered`、`hover()`、`unhover()`、`resetHover()` |
| [`focusable`](../../src/components/plugins/kits/focusable/focusable.ts) | 感知自身或后代焦点，主动聚焦或失焦 | `includeChildren`、`focused`、`focus()`、`blur()` |
| [`clickable`](../../src/components/plugins/kits/clickable/clickable.ts) | 让宿主响应点击和键盘激活，感知按下、悬停与焦点 | `onClick`、`preventReentry`、`pressed`、`click()` |
| [`typeable`](../../src/components/plugins/kits/typeable/typeable.ts) | 从原生输入框或多行文本框接收文本、按键和焦点变化 | `onInput`、`onKeyDown`、`element`、`focused` |
| [`shortcut`](../../src/components/plugins/kits/keyboard/keyboard.ts) | 为一个动作绑定快捷键，宿主自身聚焦时生效 | `key`、`action`，见[清单菜单](../../src/components/kits/Menu/examples/actions.tsx) |
| [`keyboard`](../../src/components/plugins/kits/keyboard/keyboard.ts) | 绑定单键、组合键和共用动作的多个快捷键，默认不开栈 | `shortcuts`、`stack`、`push()`、`pop()`，见[快捷键计数器](../../src/components/plugins/kits/keyboard/examples/shortcut-counter.tsx)和[键盘与导航](Plugin.md#键盘与导航) |
| [`navigation`](../../src/components/plugins/kits/navigation/navigation.ts) | 通过控制器或键盘移动，默认开栈保存父层位置 | `items`、`loop`、`stack`、`getChildren`、`current`、`currentIndex`、`next()`、`previous()`、`first()`、`last()`、`goTo()`、`enter()`、`back()`，见[旅行目的地示例](../../src/components/plugins/kits/navigation/examples/travel-destinations.tsx)和[列表导航](Plugin.md#列表导航) |
| [`link`](../../src/components/plugins/kits/link/link.ts) | 用原生链接包裹宿主，保留宿主标签和引用 | 已知地址传 `href`，需要在点击时取地址则传 `resolveHref` |

## 拖动与排版

| 入口 | 需要完成的操作 | 常用配置或控制能力 |
| --- | --- | --- |
| [`dragGesture`](../../src/components/plugins/kits/dragGesture/dragGesture.ts) | 获取指针拖动的起止和位移，如调整宽度 | `activationDistance`、`onStart`、`onMove`、`onEnd`、`cancel()` |
| [`draggable`](../../src/components/plugins/kits/dragAndDrop/draggable/draggable.ts) | 从节点发起页面内拖动并携带数据 | `payload`、`dragging`、`enable()`、`disable()` |
| [`droppable`](../../src/components/plugins/kits/dragAndDrop/droppable/droppable.ts) | 判断能否接收页面内拖动或外部文件，处理放下动作 | `accepts`、`onDrop`、`hovering`、`acceptable` |
| [`dragAndDrop`](../../src/components/plugins/kits/dragAndDrop/dragAndDrop.ts) | 配对拖动端与接收端，隔离不同组的内部拖放 | 同一组的 `plugins.draggable` 和 `plugins.droppable` 分别交给两个宿主 |
| [`flowArea`](../../src/components/plugins/kits/flow/flowArea.ts) | 划定拖动排版区域，取得分组和分隔线 | `groups`、`dividers`、`renderDivider` |
| [`flow`](../../src/components/plugins/kits/flow/flow.ts) | 让已有内容加入最近的排版区域，移动时保留节点 | 传入区域内唯一的 `id`，见 [Flow 示例](../../src/components/plugins/kits/flow/README.md) |

## 定位、浮层与显示

| 入口 | 需要完成的操作 | 常用配置或控制能力 |
| --- | --- | --- |
| [`absolute`](../../src/components/plugins/kits/position/position.ts) | 让宿主脱离普通布局，使用绝对定位 | `inset`、`top`、`right`、`zIndex` |
| [`fixed`](../../src/components/plugins/kits/position/position.ts) | 让宿主使用固定定位 | 支持与 `absolute` 相同的偏移和层级配置 |
| [`topLayer`](../../src/components/plugins/kits/topLayer/topLayer.ts) | 将已有节点提升到浏览器顶层，退出时恢复原位置 | `active`、`enter()`、`leave()` |
| [`menu`](../../src/components/plugins/kits/menu/menu.ts) | 多个按钮共用动作菜单，支持键盘、指针和子菜单 | `items`、`onSelect`、`isDisabled`、`plugins.trigger`、`plugins.body`、`controller.item(id)`、`controller.submenu`，见[多入口菜单](Plugin.md#多入口菜单)和[可交互示例](../../src/components/plugins/kits/menu/examples/shared-actions.tsx) |
| [`popover`](../../src/components/plugins/kits/Popover/popover.ts) | 按本次触发来源定位浮层，管理显隐和焦点 | `plugins.trigger`、`plugins.body`、`isOpen`、`showPopover()`、`hidePopover()`、`togglePopover()` |
| [`tooltip`](../../src/components/plugins/kits/tooltip/tooltip.tsx) | 悬停或聚焦时展示简短说明，自动关联描述 | `content`、`$anchorPosition`、`$anchorGap`、`isOpen` |
| [`tabularNum`](../../src/components/plugins/kits/tabular-num/tabular-num.ts) | 让计数、价格等动态数字使用等宽数字字形 | `use={tabularNum()}` |

## State 和 Task 插件

这两项使用各自的安装协议，不能交给宿主的 `use`。

| 入口 | 需要完成的操作 | 安装位置 |
| --- | --- | --- |
| [`stateHistoryStack`](../../src/foundation/createState/plugins/stateHistoryStack/index.ts) | 在 State 上通过 `prev` 读取上一次生效的值 | `createState(value, { plugin: [stateHistoryStack] })` |
| [`taskDOMReady`](../../src/components/plugins/tools/taskDOMReady.ts) | 让任务等待节点接入文档，执行前复核节点仍然有效 | FNKit 的 `task(core, { plugin: [taskDOMReady(domProxy)] })` |

定义自己的插件、配置多个角色或接入宿主时，见 [Plugin 使用参考](Plugin.md) 和 [Plugin 命名习惯](../guide/Plugin命名习惯.md)。公开入口由 [组件出口](../../src/components/index.ts) 和 [Foundation](../../src/foundation/index.ts) 汇总。
