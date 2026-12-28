# Plugin 使用参考

**Plugin 是能力的轻包装器。** 它把一项或多项交互、结构或样式能力组合成一个可直接使用的功能。调用者提供宿主和内容，通过 `use` 把功能接到宿主上，通过 Controller 读取状态或执行操作。

**「轻」指能力模块可以脱离 Plugin 独立使用。** 模块有自己的调用方式，即使被 Plugin 包装起来，其他代码仍能直接调用它，无需先创建 Plugin。组件和其他 Plugin 也可以直接复用整个 Plugin，无需了解它用了哪些模块、怎样把它们组合起来。一个 Plugin 即使集成了很多能力，也可以是轻包装器。

## 什么时候直接复用 Plugin

**UI 组件需要的交互已有 Plugin 提供时，优先直接接入这个 Plugin。** 组件本身就要组织内容、安排布局、呈现状态。再逐个接入底层模块，组件还得协调事件、状态变化和清理时机。例如 [`Button`](../../src/components/kits/Button/Component.tsx) 用 `use={clickable()}` 接入点击行为，悬停、聚焦和按下状态由 [`clickable`](../../src/components/plugins/kits/clickable/clickable.ts) 统一管理。

编写 Plugin 时也可以直接复用另一个 Plugin，或按需调用能力模块。[`navigation`](../../src/components/plugins/kits/navigation/navigation.ts) 同时用了这两种方式。

- **需要完整的宿主行为，复用 Plugin。** `navigation` 指定各按键对应的导航动作，通过 `addProps({ use: keyboard_ })` 接入配置好的 [`keyboard`](../../src/components/plugins/kits/keyboard/keyboard.ts)。监听按键、匹配快捷键、跳过输入法组合事件都由 `keyboard` 负责。
- **只需要模块本身的功能，直接调用模块。** `navigation` 用 FNKit 的 `createStack()` 保存父层位置。`keyboard` 开启临时按键方案时也用它保存各层方案。栈只负责存取值，脱离这两个 Plugin 也能照常使用。

## 在组件中使用 Plugin

定义独立界面组件时使用 [Kit](Kit.md)。选择 Hook、组件或 Plugin 的依据见 [能力归属教程](../tutorial/什么时候应该使用hooks什么时候应该使用plugin.md)。

在组件模板中配置单个插件时，可写 `const { plugin: flowArea_, controller } = configPlugin(flowArea)`。把 `flowArea_` 交给容器的 `use`，由模板读取 `controller.groups`。需要让用户拖动已有内容、并排对照或自定义分隔线时，跟着 [Flow 首次使用](../../src/components/plugins/kits/flow/README.md) 运行完整示例。

## 在 DOM 中识别插件

通过 `use` 接入后，基础设施把定义中的 `name` 原样写入宿主的 `data-plugin`。多个名称由空格分隔，选择器使用 `[data-plugin~="absolute"]`。同一插件名只登记一次，各实例保留自己的行为。暂时禁用交互时，身份仍在，移除插件才撤回对应名称。

例如 `<Button use={absolute({ top: 8, right: 8 })}>关闭</Button>` 同时带有 `absolute`、`clickable`、`hoverable` 和 `focusable`。定位声明见[样式文件写法](../style/样式文件写法.md#让父布局识别自行定位的元素)。

名称、角色和样式的分工见 [Style System 中的 Plugin 设计](../style/Plugin设计.md)。

## 定义与构建

以下入口从包根 `@edsolater/uikit` 导入。

定义可放在模块顶层。组件逻辑和插件内部用 `configPlugin` 配置单个插件或多角色组合。只有在 JSX 的 `use` 属性里内联配置时，才直接调用插件。每次配置执行各自的 core，立即交付声明和完整 Controller。

| 查询项 | 单个插件 | 多角色组合 |
| --- | --- | --- |
| 定义入口 | `createInactivePlugin({ name, pluginCore })` | `createInactivePlugins({ role: { name, pluginCore }, ... }, options?)` |
| 定义的返回类型 | `InactivePlugin<Options, Members, Props>` | `InactivePlugins<Definitions, Extra>` |
| 组件内配置 | `configPlugin(typeable, options)` | `configPlugin(popover, options)` |
| 配置参数 | 本次构建的 Options。有必填字段时必须传入 | `PluginsOptions<Definitions>` 按角色提供 Options。必填角色必须传入，全部角色可缺省时可省略参数 |
| 执行范围 | 本次配置执行一次 core | 本次配置依次构建所有角色，每个角色执行一次 core，同次构建的角色共享内部身份 |
| 配置的返回值 | `{ plugin, controller }`，类型为 `PluginResult<Members, Props>` | `{ plugins, controller }`。`plugins.role` 是该角色的完整结果，`controller.role` 引用同一个角色 Controller |
| 额外控制成员 | 由本次 core 返回 | 可选的 `options.controller(controllers)` 在角色构建完成后增加组合快捷成员。可直接引用角色现有成员，快捷名应与角色名不同 |
| 交给宿主的值 | `result.plugin` 或 `result` | `result.plugins.role.plugin` 或 `result.plugins.role` |

`PluginCore<Options, Members, Props>` 是收到 `PluginCoreContext<Options, Props>` 并返回业务成员的函数。Options 描述配置，Members 描述 Controller，Props 描述可提交的字段，缺省使用 Piv 节点的补充声明。

**给组件增加方法。** 在 pluginCore 中调用 `addController({ focus, blur })`，Kit 会在 use 接入时登记这两个成员。直接传配置结果或只传 plugin 均可。单独 return 的成员只交给配置者，独立 Piv 继续消费节点声明。嵌套 use 也沿用已有声明位置，首次未接入的位置不发布控制能力。

| core 上下文成员 | 输入或输出的含义 | 使用时机 |
| --- | --- | --- |
| `addController(members)` | 向当前 Kit 实例交付指定成员 | 插件配置时声明，接入时生效，同名后登记者覆盖前者 |
| `pluginOptions` | 本次调用的配置 | 构建状态、业务操作和声明时读取 |
| `addProps(declaration)` | `PluginAddProps<Props>`，将一份补充声明纳入 Plugin。可以提交多份 | 构建时声明 `as`、`if`、class、事件、`domRef` 或嵌套的 `use` |
| `domProxy` | 首次实际 DOM 的异步引用，同一次构建中重复读取取得同一个代理 | 构建时读取以登记首次节点引用，之后按需等待或检查节点 |
| `id` | 同次组合构建共享的内部身份。单独构建时为 `undefined` | 仅由需要角色协作的 core 读取，调用者按角色提供配置即可 |

### 单个插件的示例

将固定状态和点击行为附到订单按钮，调用方也能通过 Controller 清除固定状态。

```tsx
import {
  Button,
  configPlugin,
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
  const { plugin: pinnable_, controller } = configPlugin(pinnable, { initiallyPinned: false })
  return (
    <>
      <Button use={pinnable_}>固定订单</Button>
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
  configPlugin,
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
  const { plugins: transfer_, controller } = configPlugin(transfer, {
    draggable: { payload: '订单凭据' },
    droppable: { onDrop() { message.set('已接收') } },
  })
  return (
    <>
      <Card use={transfer_.draggable}>拖动订单凭据</Card>
      <Card use={transfer_.droppable}>{message}</Card>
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
| `props => 配置结果` | 同步取得配置结果。参数是本实例最终 Props 的 Promise 代理 |
| 上述条目的数组 | 从左到右递归展开。数组可包含函数，函数也可返回数组或另一个配置函数 |
| 组合结果、整个 `plugins` 角色集合 | 从组合中选择一个具体角色。插件工厂需要选项时要显式调用，直接传函数会把 Props 代理作为参数 |

`isPlugin(value)` 识别带 `pluginMarker` 的 Plugin 对象。`readPlugin(input)` 从有效 PluginInput 取得 Plugin。框架内部的声明展开沿同一协议完成。保存已经配置的 Plugin 时使用 `_` 后缀，详见 [Plugin 命名习惯](../guide/Plugin命名习惯.md)。

Plugin 可以通过 `addProps({ use: child_ })` 接入另一个 Plugin。同一次构建结果可以交给多个节点，各节点消费其声明，但共享这次构建的状态和 Controller。需要独立状态或指向各自节点的控制入口时，应分别配置。

`use` 接入声明，不重跑 core，也不把业务成员加入宿主的 Controller。上层 Kit 接入过的 Plugin 条目不会在 Piv 重复展开，未消费的字段仍可转交。直接 Props 有更高优先级，声明的节点字段及其累加以宿主契约为准。首次渲染登记字段，之后更新声明值。`children` 和 Kit 的组件 `ref` 由调用方直接提供。详见 [Piv 的补充声明](Piv.md#补充声明与-plugin)。

### 用最终 Props 配置插件

保存按钮只声明一次业务动作。点击按钮或在按钮自身聚焦时按 Ctrl+S 都会执行它。

```tsx
<Button onClick={save} use={props => shortcut({ key: 'ctrl+s', action: props.onClick })}>
  保存
</Button>
```

**这里的 `props` 是 Promise 代理。** 同一宿主内，直接声明、`shadowProps` 和 Plugin 补充声明中的配置函数共享它。配置时可以先传递字段来源，等最终 Props 合并完成后，插件会读取当前值。保存动作更新后，快捷键跟随新函数。等待、清空或收到监听描述对象及数组时，该绑定放行，其他独立绑定仍可处理。需要鼠标事件的处理器应单独指定键盘动作。

同一个按钮可按需要选下面任一种形式。`plugin_` 表示已经配置的另一个插件。

```tsx
use={props => [
  shortcut({ key: 'ctrl+s', action: props.onClick }),
  shortcut({ key: 'ctrl+shift+s', action: saveAs }),
]}

use={[plugin_, props => shortcut({ key: 'ctrl+s', action: props.onClick })]}

use={[plugin_, props => [
  shortcut({ key: 'ctrl+s', action: props.onClick }),
  shortcut({ key: 'ctrl+shift+s', action: saveAs }),
]]}
```

配置函数必须同步交付声明。把字段交给支持 Source 的选项，例如 `action`。需要实际布尔值、数组或函数时，在消费位置读取，不能在配置中用 `if (props.disabled)` 判断，也不能等待本次配置自己提供的值。`await props` 可在配置结束后取得本层非消费视图。`then`、`catch`、`finally` 由 Promise 协议使用。

在[快捷键计数器](../../src/components/plugins/kits/keyboard/examples/shortcut-counter.tsx)里先用方向键改变数字，再聚焦保存按钮并按 Ctrl+S，查看上次保存的计数。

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

## 键盘与导航

单个操作用 `shortcut`，一组按键用 `keyboard`。两者共用相同的按键处理。下例把绑定放在清单卡片上，菜单关闭时卡片仍可聚焦。菜单项的 `shortcut` 字段只显示提示。

```tsx
const key = 'ctrl+alt+j'
const view = (
  <Card use={shortcut({ key, action: duplicate })}>
    <Menu label="更多操作" items={[{ label: '创建副本', shortcut: key, onSelect: duplicate }]} />
  </Card>
)
```

`ShortcutKey` 是 `KeyboardKey` 的别名。`formatShortcut(key)` 用同一套规则生成提示，多个组合键时显示第一个。见[清单示例](../../src/components/kits/Menu/examples/actions.tsx)。

在 [Keyboard 示例](../../src/components/plugins/kits/keyboard/examples/shortcut-counter.tsx) 中，用 Tab 聚焦卡片，按 ↑ 和 Shift+↑ 把计数从 0 加到 11。按 Enter 请求清零后，方向键暂停计数。按 Esc 保留 11，或再按 Enter 清零。两种操作都会恢复计数快捷键。

[`keyboard`](../../src/components/plugins/kits/keyboard/keyboard.ts) 可以单独使用。`+` 连接同时按下的键，逗号让多个快捷键共用一个动作。按键名不区分大小写，修饰键顺序不限，必须全部匹配。例如按 Ctrl+J 只触发 `ctrl+j`，不会触发 `j`。

```tsx
return <Card use={keyboard({
  shortcuts: {
    escape: closePanel,
    'up, left': previous,
    'down, right': next,
    'ctrl+alt+j, ctrl+alt+left': focusLeftGroup,
    'ctrl+,': openSettings,
  },
})}>按 Esc 关闭面板</Card>
```

键名支持 `esc`、`escape`，方向键可写 `left` 或 `ArrowLeft`，空格写 `space`。`cmd`、`win` 与 `meta` 表示同一个修饰键。逗号本身可以作主键，例如 `'ctrl+,, ctrl+p'`。编辑器通过 FNKit 的 `MayEnum` 提示常用写法，其他字符串也允许输入，拼写错误不会产生类型错误。

宿主默认可用 Tab 聚焦，已有的 `tabIndex` 会保留。只处理宿主自身收到的 `keydown`，跳过输入法组合、已取消的事件和子控件的按键。按住 Shift 时先匹配实际字符，未命中再按主键区数字或标点的键位查找。例如 Shift+1 输出 `!` 时也可以匹配 `shift+1`。

回调接收 `{ element, event }`。同步返回 `false` 表示本次放行，后续绑定可以继续尝试。如果所有绑定都放行且事件没有被取消，浏览器会执行默认行为。键盘插件不会等待异步返回值。

#### 同一个键有多个动作时

下面的按钮优先保存，当前保存动作尚未就绪、已清空或同步返回 `false` 时，Ctrl+S 才会保存草稿。点击按钮只走原来的点击处理。

```tsx
<Button
  onClick={save}
  use={props => [
    // props 是最终 Props 的 Promise 代理。这里传递动作来源，键盘插件在动作就绪后注册。
    shortcut({ key: 'ctrl+s', action: props.onClick }),
    shortcut({ key: 'Ctrl+S', action: saveDraft }),
  ]}
>
  保存
</Button>
```

- **独立插件**按同一 `use` 数组展开后的顺序尝试，混用 `shortcut` 和 `keyboard` 也一样。首个处理成功的动作取消默认行为，后续键盘插件跳过该事件。动作就绪的先后和同位置更换插件都不改变优先级。
- **同一份 `shortcuts` 表**只保留每个键最后写入的绑定。例如 `esc` 和 `Escape` 指向同一键。直接配置 `undefined` 会跳过该项，已写入的动态来源后来清空则不会恢复被覆盖的动作。
- **临时方案**只替换当前 `keyboard` 实例的整张表。栈顶没有匹配项时，其他独立插件仍可处理该键。

`keyboard` 默认不开栈，`push` 和 `pop` 不改变按键。需要临时切换方案时显式开启。

```ts
const { plugin: keyboard_, controller } = configPlugin(keyboard, {
  stack: true,
  shortcuts: { escape: closePanel },
})
controller.push({ escape: cancelEdit }) // 编辑时只取消编辑，未绑定的键不会触发上一层动作。
controller.pop() // 结束编辑后恢复 Esc 关闭面板。
```

### 列表导航

在[旅行目的地示例](../../src/components/plugins/kits/navigation/examples/travel-destinations.tsx)中聚焦卡片，依次按 →、Enter、→、Enter，路径变成「江苏 / 苏州 / 拙政园」。连按两次 Esc，先回到苏州，再回到江苏。

[`navigation`](../../src/components/plugins/kits/navigation/navigation.ts) 已经配置了 `keyboard`。卡片自身聚焦时，方向键在同层移动，Home 和 End 跳到首尾。下面的「下一项」按钮和方向键共用同一个 `controller.current`，卡片会显示最新位置。

```tsx
const { plugin: navigation_, controller } = configPlugin(navigation, {
  items: ['浙江', '江苏'],
  getChildren: place => place === '江苏' ? ['南京', '苏州'] : undefined,
})
return (
  <Flex>
    <Card use={navigation_}>{controller.current}</Card>
    <Button onClick={controller.next}>下一项</Button>
  </Flex>
)
```

导航默认开栈，保存每层离开时的成员标识。按 Enter 或调用 `controller.enter()` 时，`getChildren` 根据当前标识返回下一层。返回 `undefined` 表示没有下一层，返回 `[]` 会进入空层。已有下一层列表时，可直接调用 `controller.enter(items)`。按 Esc 或调用 `controller.back()` 会回到上一层，即使列表重排也能找回原成员。

只需同层移动时，传 `stack: false`。这时不会调用 `getChildren`，`enter` 和 `back` 也不会改变位置。关闭导航栈时的 Enter 和 Esc、没有下一层时的 Enter、根层的 Esc 都保留浏览器的默认行为。首尾默认停在边界，传 `loop: true` 可循环移动。

## 多入口菜单

两个按钮可以共用一份菜单。只配置一次 [`menu`](../../src/components/plugins/kits/menu/menu.ts)，把同一个 `trigger` 交给两个按钮，把 `body` 交给一张卡片。下面的例子会显示刚执行的动作。

```tsx
const actions = ['复制', '重命名']
const lastAction = createState('尚未操作')
const { plugins: menu_, controller } = configPlugin(menu<string>, {
  items: actions,
  onSelect: lastAction.set,
})

return (
  <Flex>
    <Button use={menu_.trigger}>工具栏操作</Button>
    <Button use={menu_.trigger}>页面操作</Button>
    <Card use={menu_.body}>
      <For each={actions}>
        {id => <Text use={controller.item(id)}>{id}</Text>}
      </For>
    </Card>
    <Text>{lastAction}</Text>
  </Flex>
)
```

`items` 给出本层顺序，`controller.item(id)` 把实际节点和标识配对。标识在同层内唯一，可以和显示文字不同。通过 `controller.current` 读取当前项，通过 `controller.isOpen` 读取展开状态。需要保留暂时不可用的命令时，传入 `isDisabled(id)`。用户可以移到它并读到禁用状态，激活时不会执行。

在[多入口操作示例](../../src/components/plugins/kits/menu/examples/shared-actions.tsx)中，「分享」会展开子菜单。用 `configPlugin(controller.submenu<string>, { id, items, onSelect })` 配置子层。把子层的 `trigger` 直接交给父层的「分享」，它已包含这个父项的登记。子层使用自己的 `body` 和 `controller.item(id)`。选择具体动作时，只有该层收到一次回调，整组菜单随即关闭。

| 操作 | 结果 |
| --- | --- |
| 在按钮上点击或按 Enter、空格、↓ | 在本次按钮旁打开，定位到首项。按 ↑ 打开时定位到末项 |
| ↑、↓、Home、End 或移动指针 | 上下循环、跳到首尾或指向对应项。焦点留在本层正文 |
| 点击、Enter 或空格 | 执行动作或展开子菜单。→ 只展开子菜单 |
| 子层按 ← 或 Esc | 回到父层，仍停在打开子菜单的那一项 |
| 根层按 Esc | 关闭菜单，焦点回到本次打开它的按钮 |
| Tab、Shift+Tab 或点击外部输入框 | 退出菜单，继续移动焦点或直接输入 |

## 内置能力

focusable、clickable 和 typeable 各自提供 `$headless?: boolean`：缺省 false，构建时固定，不接受 Source 或 State。只要能力、由宿主自行绘制时，在最外层传 `$headless: true`，不会清除用户或浏览器原有轮廓。外层自己决定复用哪些内部外观，不向内层机械透传配置；clickable 和 typeable 都固定以无外观方式复用内部焦点行为，再自行选择共享焦点样式。

`focusable` 的导航轮廓由浏览器 `:focus-visible` 决定，不因鼠标点击按钮或卡片附带的 focus 就画圈。容器传 `includeChildren: true` 时，仍感知所有后代焦点，但只在自身或后代具有可见焦点时提示。鼠标文本编辑可能仍需要可见焦点，不按输入设备一刀切隐藏；组件自有编辑边框和状态保持不变。见 [焦点反馈示例](../../src/components/plugins/kits/focusable/examples/focus-feedback.tsx)。

按用途查找全部内置插件、配置入口和控制能力，见 [Plugin 能力索引](PluginIndex.md)。

源码入口见 [单个插件](../../src/components/plugins/tools/createInactivePlugin.ts) 和 [角色组合](../../src/components/plugins/tools/createInactivePlugins.ts)。
