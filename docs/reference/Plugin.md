# Plugin 使用参考

Plugin 把交互、结构或样式能力交给已有宿主。调用者提供宿主和内容，Plugin 提供声明及控制入口。定义独立界面组件时使用 [Kit](Kit.md)。选择 Hook、组件或 Plugin 的依据见 [能力归属教程](../tutorial/什么时候应该使用hooks什么时候应该使用plugin.md)。

在组件模板中创建单个插件时，可写 `const { plugin: letFlowArea, controller } = usePlugin(flowArea)`。把 `letFlowArea` 交给容器的 `use`，由模板读取 `controller.groups`。需要让用户拖动已有内容、并排对照或自定义分隔线时，跟着 [Flow 首次使用](../../src/components/plugins/kits/flow/README.md) 运行完整示例。

## 在 DOM 中识别插件

通过 `use` 接入后，基础设施把定义中的 `name` 原样写入宿主的 `data-plugin`。多个名称由空格分隔，选择器使用 `[data-plugin~="absolute"]`。同一能力只登记一次名称，各实例保留自己的行为。暂时禁用交互时，身份仍在，移除插件才撤回对应名称。

例如 `<Button use={absolute({ top: 8, right: 8 })}>关闭</Button>` 同时带有 `absolute`、`clickable`、`hoverable` 和 `focusable`。定位声明见[样式文件写法](../style/样式文件写法.md#让父布局识别自行定位的元素)。

名称、角色和样式的分工见 [Style System 中的 Plugin 设计](../style/Plugin设计.md)。

## 定义与构建

以下入口从包根 `@edsolater/uikit` 导入。

定义可放在模块顶层，返回一个配置函数。配置函数在组件作用域内调用，也可内联在 JSX 中。每次配置执行各自的 core，立即交付声明和完整 Controller。

| 查询项 | 单个能力 | 多角色组合 |
| --- | --- | --- |
| 定义入口 | `createInactivePlugin({ name, pluginCore })` | `createInactivePlugins({ role: { name, pluginCore }, ... }, options?)` |
| 定义的返回类型 | `InactivePlugin<Options, Members, Props>` | `InactivePlugins<Definitions, Extra>` |
| 配置参数 | 本次构建的 Options。有必填字段时必须传入 | `PluginsOptions<Definitions>` 按角色提供 Options。必填角色必须传入，全部角色可缺省时可省略参数 |
| 执行范围 | 本次配置执行一次 core | 本次配置依次构建所有角色，每个角色执行一次 core，同次构建的角色共享内部身份 |
| 配置的返回值 | `{ plugin, controller }`，类型为 `PluginResult<Members, Props>` | `{ plugins, controller }`。`plugins.role` 是该角色的完整结果，`controller.role` 引用同一个角色 Controller |
| 额外控制成员 | 由本次 core 返回 | 可选的 `options.controller(controllers)` 在角色构建完成后增加组合快捷成员。可直接引用角色现有成员，快捷名应与角色名不同 |
| 交给宿主的值 | `result.plugin` 或 `result` | `result.plugins.role.plugin` 或 `result.plugins.role` |

`PluginCore<Options, Members, Props>` 是收到 `PluginCoreContext<Options, Props>` 并返回业务成员的函数。Options 描述配置，Members 描述 Controller，Props 描述可提交的字段，缺省使用 Piv 节点的补充声明。

| core 上下文成员 | 输入或输出的含义 | 使用时机 |
| --- | --- | --- |
| `pluginOptions` | 本次调用的配置 | 构建状态、业务操作和声明时读取 |
| `addProps(declaration)` | `PluginAddProps<Props>`，将一份补充声明纳入 Plugin。可以提交多份 | 构建时声明 `as`、`if`、class、事件、`domRef` 或嵌套的 `use` |
| `domProxy` | 首次实际 DOM 的异步引用，同一次构建中重复读取取得同一个代理 | 构建时读取以登记首次节点引用，之后按需等待或检查节点 |
| `id` | 同次组合构建共享的内部身份。单独构建时为 `undefined` | 仅由需要角色协作的 core 读取，调用者按角色提供配置即可 |

### 单个能力的示例

将固定状态和点击行为附到订单按钮，调用方也能通过 Controller 清除固定状态。

```tsx
import {
  Button,
  createInactivePlugin,
  createState,
  type PluginCoreContext,
} from '@edsolater/uikit'

type PinOptions = { initiallyPinned: boolean }

const pinnable = createInactivePlugin({
  name: 'pinnable',
  pluginCore({ pluginOptions, addProps }: PluginCoreContext<PinOptions>) {
    const pressed = createState<'true' | 'false'>(
      pluginOptions.initiallyPinned ? 'true' : 'false',
    )
    addProps({
      htmlProps: { 'aria-pressed': pressed },
      on: {
        click() {
          pressed.set(value => value === 'true' ? 'false' : 'true')
        },
      },
    })
    return {
      clear() {
        pressed.set('false')
      },
    }
  },
})

function PinExample() {
  const { plugin: letPinnable, controller } = pinnable({ initiallyPinned: false })
  return (
    <>
      <Button use={letPinnable}>固定订单</Button>
      <Button onClick={controller.clear}>清除固定</Button>
    </>
  )
}
```

### 多角色组合的示例

分别交付拖动和接收角色，使用组合 Controller 停止拖动。

```tsx
import {
  Button,
  Card,
  createInactivePlugins,
  createState,
  draggablePluginCore,
  droppablePluginCore,
} from '@edsolater/uikit'

const transfer = createInactivePlugins({
  draggable: { name: 'draggable', pluginCore: draggablePluginCore },
  droppable: { name: 'droppable', pluginCore: droppablePluginCore },
})

function TransferExample() {
  const message = createState('放到这里')
  const { plugins, controller } = transfer({
    draggable: { payload: '订单凭据' },
    droppable: { onDrop() { message.set('已接收') } },
  })
  return (
    <>
      <Card use={plugins.draggable}>拖动订单凭据</Card>
      <Card use={plugins.droppable}>{message}</Card>
      <Button onClick={() => controller.draggable.disable()}>停止拖动</Button>
    </>
  )
}
```

UIKit 的 `dragAndDrop` 已提供同一角色组合。Popover 提供 `trigger`、`body` 角色及组合快捷方法，见 [Popover 规格](../../src/components/plugins/kits/Popover/SPEC.md)。

## 宿主接入与字段消费

| `use` 输入 | 接入结果 |
| --- | --- |
| 带标识的 `Plugin` | 展开其中已经提交的声明 |
| 含有效 `plugin` 的对象，如完整的单元或角色结果 | 只展开其中的 Plugin，忽略 Controller 等附加成员 |
| 上述条目的数组 | 将多个能力接到一个宿主，沿该宿主的字段合并规则处理 |
| 创建函数、组合结果、整个 `plugins` 角色集合 | 这些对象不属于 `PluginInput`。先配置创建函数，或从组合中选择一个具体角色 |

`isPlugin(value)` 识别带 `pluginMarker` 的 Plugin 对象。`readPlugin(input)` 从有效 PluginInput 取得 Plugin。框架内部的声明展开沿同一协议完成。保存已经配置的 Plugin 时使用 `let` 前缀，详见 [Plugin 命名习惯](../guide/Plugin命名习惯.md)。

Plugin 可以通过 `addProps({ use: childResult })` 接入子能力。同一次构建结果可以交给多个节点，各节点消费其声明，但共享这次构建的状态和 Controller。需要独立状态或指向各自节点的控制入口时，应分别配置。

`use` 接入声明，不重跑 core，也不把业务成员加入宿主的 Controller。上层 Kit 接入过的 Plugin 条目不会在 Piv 重复展开，未消费的字段仍可转交。直接 Props 有更高优先级，声明的节点字段及其累加以宿主契约为准。首次渲染登记字段，之后更新声明值。`children` 和 Kit 的组件 `ref` 由调用方直接提供。详见 [Piv 的补充声明](Piv.md#补充声明与-plugin)。

## Controller、节点与清理

Controller 在配置返回时已完整。纯状态操作按其自身契约执行。依赖 DOM 的操作还要确认本次构建的节点已就绪。

| 入口 | 取得什么 | 生命周期边界 |
| --- | --- | --- |
| `domRef(element)` | 每个实际宿主交付的真实节点 | 适合逐节点接入资源。回调返回的清理函数随该声明换接、清空或作用域退出执行 |
| `await domProxy` | 本次构建首次交付的节点 | 取得节点不代表它已连接文档。代理保留首次对象，也不会追踪根节点更换 |
| `domProxy.isReady(observeRoot?, signal?)` | 等待连接，返回 `Promise<boolean>` | 创建代理的作用域退出或重跑时返回 `false`，调用方取消按原原因拒绝。可指定 Document 或 ShadowRoot 作为观察根 |
| `domProxy.isAttached(element)` | 同步检查节点已连接且创建作用域仍有效 | 在实际操作前复核，适合有异步间隔的节点操作 |
| `taskDOMReady(source)` | FNKit Task 的插件，执行时提供 `el` | 等待并在操作前复核节点，节点不可用时跳过并交付 `false`，调用方取消仍会拒绝 |

Plugin 的控制对象、宿主节点资源和创建作用域各有自己的生命周期。真实节点的 `if` 暂时隐藏沿用 Piv 的显隐契约，同一元素可重新接入。归节点声明的资源用 `domRef` 清理，归创建作用域的资源用该作用域的清理能力。Controller 留在外部变量中并不延长资源有效期。见 [Plugin 控制入口教程](../tutorial/外部获取plugin内部状态并使用.md)。

## 内置能力

focusable、clickable 和 typeable 各自提供 `$headless?: boolean`：缺省 false，构建时固定，不接受 Source 或 State。只要能力、由宿主自行绘制时，在最外层传 `$headless: true`，不会清除用户或浏览器原有轮廓。外层自己决定复用哪些内部外观，不向内层机械透传配置；clickable 和 typeable 都固定以无外观方式复用内部焦点行为，再自行选择共享焦点样式。

`focusable()` 的导航轮廓由浏览器 `:focus-visible` 决定，不因鼠标点击按钮或卡片附带的 focus 就画圈。容器传 `includeChildren: true` 时，仍感知所有后代焦点，但只在自身或后代具有可见焦点时提示。鼠标文本编辑可能仍需要可见焦点，不按输入设备一刀切隐藏；组件自有编辑边框和状态保持不变。见 [焦点反馈示例](../../src/components/plugins/kits/focusable/examples/focus-feedback.tsx)。

| 公开入口 | 适用职责 | 详细契约 |
| --- | --- | --- |
| `clickable`、`focusable`、`hoverable` | 点按与键盘激活、焦点、悬停 | [clickable](../../src/components/plugins/kits/clickable/clickable.spec.md)、[focusable](../../src/components/plugins/kits/focusable/focusable.spec.md)、[hoverable](../../src/components/plugins/kits/hoverable/hoverable.spec.md) |
| `typeable` | 原生输入节点的文本、焦点与键盘事件 | [typeable](../../src/components/plugins/kits/typeable/typeable.spec.md) |
| `dragGesture`、`draggable`、`droppable`、`dragAndDrop` | 指针手势、拖动材料、接收材料、组织配对角色 | [手势](../../src/components/plugins/kits/dragGesture/dragGesture.spec.md)、[拖动](../../src/components/plugins/kits/dragAndDrop/draggable/draggable.spec.md)、[接收](../../src/components/plugins/kits/dragAndDrop/droppable/droppable.spec.md) |
| `topLayer`、`createPopoverPlugins`、`tooltip` | 低层原生浮出、锚定浮层的角色组合、简短辅助说明 | [topLayer](../../src/components/plugins/kits/topLayer/topLayer.spec.md)、[Popover](../../src/components/plugins/kits/Popover/SPEC.md)、[Tooltip](../../src/components/plugins/index.spec.md#浮层能力) |
| `tabularNum` | 让变化的数字沿用等宽数字字形 | [tabularNum](../../src/components/plugins/kits/tabular-num/tabular-num.ts) |

源码入口见 [单个能力](../../src/components/plugins/tools/createInactivePlugin.ts) 和 [角色组合](../../src/components/plugins/tools/createInactivePlugins.ts)。
