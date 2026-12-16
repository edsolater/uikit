# Plugin 命名习惯

Plugin 的名称区分能力入口和已经配置好的插件，让扫读时能看出当前对象处于哪一层。

| 对象 | 命名习惯 | 示例 |
| --- | --- | --- |
| 能力配置入口 | 优先使用表达能力的 `…able`，已有自然名称可以保留。 | `focusable`、`clickable`、`typeable`、`tooltip`、`dragGesture` |
| 配置后保存的 Plugin | 使用 `let` 前缀，保留原能力名作为抓手并采用驼峰命名。 | `letFocusable`、`letClickable`、`letTypeable`、`letTooltip`、`letDragGesture` |
| Controller 或其成员 | 按实际用途命名，需要哪些成员就解构哪些。 | `focused`、`input`、`focus`、`cancelDrag` |

`let` 是变量名的一部分，表示能力已配置；变量仍可使用 `const` 声明。
入口采用 `…able` 是建议，配置后插件使用 `let` 前缀是统一约定，已有非 `…able` 入口也遵守。
同一作用域有多个同类插件时，可加入角色限定，例如 `letWithinFocusable`、`letOwnFocusable`。
不因这项约定修改公开配置字段、组合角色字段或 Plugin 内部标识。

```mermaid
flowchart LR
  Factory[能力配置入口 typeable] -->|传入配置| Result[配置结果]
  Result --> Plugin[Plugin letTypeable]
  Result --> Controller[Controller]
  Plugin -->|交给 use| Host[宿主节点]
  Controller -->|提供状态与操作| Consumer[当前组件或下游消费者]
```

## 直接解构已配置插件

取得配置结果时，直接解构 `plugin` 并按能力名命名，避免 `typing`、`capability` 等名称丢失与入口的稳定对应。
本地只消费 Controller 的某几个成员时，一并嵌套解构。

```tsx
const {
  plugin: letTypeable,
  controller: { element: input, focused },
} = typeable({ onInput: text => save(text) })

<Piv as="input" use={letTypeable} />
```

非 `…able` 的入口同样使用 `let` 前缀：

```tsx
const { plugin: letTooltip } = tooltip({ content: '补充说明' })
<Button use={letTooltip}>查看</Button>
```

需要将完整 Controller 上抛或传给下层时，保留完整对象，让接收方决定使用哪些控制能力。

```tsx
const { plugin: letClickable, controller } = clickable()
exposeController(controller)
<Card use={letClickable}>信息</Card>
```

直接临时调用无需为了命名新增变量，`use={clickable()}` 仍然合法。
完整配置结果是包含 `plugin` 与 `controller` 的容器，`use` 也支持直接消费这种结果；这个接口保持不变。
`let` 前缀标记的是其中的已配置 Plugin，不用于把完整结果、Controller 或角色集合伪装成单个 Plugin。

## 组合能力保留公开角色

组合结果中的角色字段沿用原协议；将某个角色的插件保存为局部变量时，为该变量加 `let` 前缀。

```tsx
const {
  plugins: {
    draggable: { plugin: letDraggable },
    droppable: { plugin: letDroppable },
  },
} = dragAndDrop({
  draggable: { payload: item },
  droppable: { onDrop: receive },
})

<><Card use={letDraggable}>材料</Card><Card use={letDroppable}>接收</Card></>
```

`plugins.draggable`、`plugins.droppable` 等字段没有改名；需要整体传递角色集合时，也无需为了局部命名把所有角色拆开。

Plugin 的构建与接入契约见 [Plugins](../../src/components/plugins/index.spec.md)。

## DOM 身份

作者直接填写 `name`，无需统一命名风格。框架把名称原样登记到 `data-plugin`，用空格分隔多个身份，因此单个名称必须非空且不含空白字符。多角色组合中，每个角色都提供自己的 `{ name, pluginCore }`，访问字段可以独立命名。

关于命名理由、角色组合和 CSS 选择器，见 [Style System 中的 Plugin 设计](../style/Plugin设计.md)。
