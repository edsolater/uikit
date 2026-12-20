# Foundation

本目录定义 UIKit 的基础状态、响应式动作、上下文契约，并接入当前 Solid 运行时。使用这些能力的 Hooks、组件和示例从 UIKit 的入口导入，不直接引用 Solid。

- `createState/` 提供可读写的 State，以及直接接受 Source 的 `val`、`set`、`slice`、`source` 和 `withDefault`。它们分别负责读取、更新、固定本次结果、派生和补默认值。[State 规范](./createState/SPEC.md)
- `createEffect.ts`：响应式动作、挂载、清理与显式提交入口。
- `context.ts`：原生 Context 提供与读取接入。
- `reactivity.ts`：库内部计算与 owner 作用域接入，不进入公开聚合出口。
- `render.ts`：渲染、根作用域、组件创建与 props 接入，保留底层调度、子树复用和惰性读取。
- `types.ts`：当前渲染运行时的类型桥接；仍沿用 Solid 类型，尚未消除类型契约对运行时的依赖。
- `index.ts`：基础状态、Effect、Context 与原生 Loading/Errored 的公开出口；包根公开 render、For、Show、createComponent 与 JSX 类型供应用挂载和组合渲染，渲染完整能力随所属模块导出，getOwner、runWithOwner、untrack、createMemo 接入仅留在内部 reactivity.ts。

需要节点身份或追踪计算时使用显式 State 构造入口。state 表达取得、跟随和展示计算，createState 表达主动创建受控根节点；二者都保留完整 State 能力，按只读方式使用属于调用约定。Capabilities 在这些工具之上提供值匹配、快照等领域组合。

`val` 读取当前已经生效的值，异步更新进行时可以读取已完成的前缀。派生计算按实际读取顺序恢复，前项仍在等时会保留已有的派生值，前项恢复后可以交付中间值。`slice` 固定调用时选中的工作，消费时等待实际读取分支的最终结果。[State 切片契约](./createState/SPEC.md)

`createRoot` 从渲染入口公开，沿用原生根作用域契约；脱离组件生命周期管理资源时，调用方负责调用其 dispose。`flush` 留在响应式动作入口，测试或宿主需要观察已提交结果时可显式调用，不以此替代业务动作的正常调度。`createComponent` 同样从渲染入口公开，保留组件求值与作用域行为；不建立另一套组件或状态协议。

UIKitRoot 属于组件层，组合根上下文、样式接入与默认主题；Foundation 的 `render`、`createRoot` 和原生 Context 继续只提供运行时接入。业务通常通过 UIKitRoot 启动，无需自行提供 Kit 根或 HTML 样式宿主。

## 来源渲染

`For` 和 `Show` 从 [flow.ts](./flow.ts) 接收 Source，在渲染边界通过 `val` 读取当前值后交给原生 Solid。组件间继续传来源，不需要先读取成值。它们不额外创建 State，不拥有另一套分支、列表、调度或清理设施。

### 列表来源直接交给 For

```tsx
import { createState, For } from '@/foundation'

function TaskList() {
  const items = createState(['核对输入', '完成提交'])
  // 原来：<For each={val(items)}>{item => <span>{item}</span>}</For>
  return <For each={items}>{(item, index) => <span>{index()}：{item}</span>}</For>
}
```

`each` 接受普通数组及其 Source，也保留 `undefined`、`null`、`false` 空列表输入与 `fallback`。条目作用域、节点身份、索引更新和移除清理全部沿用原生 For：

- 缺省或 `keyed={true}`：回调接收原始条目与索引 accessor。
- `keyed={false}`：回调接收条目 accessor 与固定索引。
- `keyed={item => item.id}`：回调接收条目 accessor 与索引 accessor。

### 条件来源直接交给 Show

```tsx
import { check, createState, Show } from '@/foundation'

function MessagePreview() {
  const message = createState<string | undefined>('提示正文')
  const enabled = check(message, text => text !== undefined)
  return <>
    {/* 原来：<Show when={val(enabled)}>已开启</Show> */}
    <Show when={enabled} fallback={<span>未开启</span>}>已开启</Show>

    {/* 缺省模式接收完成值 accessor，truthy 值变更时保留当前子项。 */}
    <Show when={message}>{text => <span>{text()}</span>}</Show>

    {/* keyed 模式接收完成值，值的身份变更时重新建立子项。 */}
    <Show when={message} keyed>{text => <span>{text}</span>}</Show>
  </>
}
```

Source 容器不参与真假判断；原生 Show 按 `when` 完成值的 JavaScript 真假选择分支，例如 false、0、空字符串和缺值均选择 fallback。`when`、`each` 自身为 getter 时，每次计算都读取当前来源，因此属性替换为另一个 Source 后继续跟随新来源。未选中的分支不会因为适配层而提前读取。

未就绪 State 或 Promise 输入沿用 [Loading](./createState/SPEC.md#原生异步接入边界) 的原生等待边界，失败沿用 Errored；完成后继续跟随仍然存活的 State 来源。直接 Promise 保持标准 Promise 的完成值语义，包装不会改变 thenable 同化规则。

这两个入口只消费最外层列表或条件来源。有运算、字符串格式化或条件短路时，仍在相应计算边界读取完成值，不能把 Source 对象直接用于 JavaScript 的 `&&`、`!` 或算术运算。

## 框架导入边界

本目录是 UIKit 与 Solid 运行时之间的唯一接入层。`src/foundation/` 之外的逻辑与业务代码（含示例）不得直接 import 或 export `solid-js`、`@solidjs/web` 及其任何子路径，类型导入同样收口到本目录。上层依据 UIKit 契约取得状态、渲染、生命周期与上下文能力，Foundation 负责与框架真实语义对接。

公开能力经 `@/foundation` 导入。内部原生计算、owner 和 untrack 经 `@/foundation` 导入。测试可按验证需要直接引用 Solid，测试不受业务导入边界限制。第三方 JSX 模块扩展由 `types/htmlPopover.d.ts` 承担。

`jsxImportSource` 等编译配置及构建产物中自动生成的运行时引用属于构建桥接；它们不授予 Foundation 外源码直接导入框架的权限。

当前接入 Solid 2。组件迁移的验收范围为 Button，其余组件与工具的已知差异见 [Solid 2 迁移计划](../../docs/plans/2026-10-20-Solid2迁移.md)。

`onMount` 对接原生 `onSettled`，动作中的读取不建立依赖，返回的清理由 Solid 管理。响应式计算应在构建阶段登记，不在挂载动作内创建，也不保存和恢复构建阶段的 owner。响应式动作登记的清理统一作为动作执行：原生运行时仍拥有清理的时机、顺序和次数，Foundation 只在执行回调时使用原生无 owner 上下文，避免清理旁读订阅触发销毁的计算，并允许公布资源已释放的状态。普通计算中的 State 写入限制不变；DOM ref 在构建阶段同步登记仍使用局部许可，保留 ref 先于 children/mount 的顺序。

## 响应式副作用

`createEffect(source, action)` 负责跟随来源执行动作。Agent 使用或改写前先看本节示例：单个来源直接传 State，多个独立来源传 tuple，确有派生计算或条件消费时才使用计算函数。示例在组件构建阶段或其他已有响应式作用域内登记，作用域退出时停止跟随并清理资源。

以下示例从 `@/foundation` 导入 `createEffect`、`createRenderEffect`、`createState`、`src` 与 `val`。

### 单个来源直接传 State

已有 `const count = createState(1)`，以前的重复包装：

```ts
createEffect(() => val(count), value => {
  document.title = `数量：${value}`
})
```

简化后，Effect 自己读取来源，动作直接接收完成值：

```ts
createEffect(count, value => {
  document.title = `数量：${value}`
})
```

调用 `src` 生成的包装函数会返回 Source，这个 Source 同样直接传给 Effect。预包装函数统一使用 `src` 前缀，让扫读时能识别 Source 输入与输出；完整写法见 [src 示例](./createState/SPEC.md#src)：

```ts
function calculateTotal(unitPrice: number, quantity: number) {
  return unitPrice * quantity
}

const srcCalculateTotal = src(calculateTotal)
const unitPrice = createState(12)
const total = srcCalculateTotal(unitPrice, 2)

createEffect(total, value => {
  document.title = `合计：${value}`
})
```

### 多个独立来源直接传 tuple

已有 `unitPrice`、`quantity` 两个 State，以前需要构造对象并手动解包：

```ts
createEffect(
  () => ({ price: val(unitPrice), quantity: val(quantity) }),
  ({ price, quantity }) => {
    document.title = `单价：${price}，数量：${quantity}`
  },
)
```

来源 tuple 保留位置和类型，调用处直接列出要跟随的来源：

```ts
createEffect([unitPrice, quantity], ([price, quantity]) => {
  document.title = `单价：${price}，数量：${quantity}`
})
```

tuple 中直接放 Source，不为已有 State 再包 getter 或调用 `val`。一个 State 的完成值本身是数组时，仍直接传该 State；动作接收完整数组，而不是把数组内容当作多个来源。

### 需要条件消费时保留计算函数

```ts
const enabled = createState(false)
const details = createState(Promise.resolve('详情'))

createEffect(
  () => val(enabled) ? val(details) : undefined,
  text => {
    document.title = text ?? '详情未开启'
  },
)
```

这里 `enabled` 为 false 时不消费 `details`。改成来源 tuple 会无条件读取两项，改变等待和依赖范围，因此保留这个条件计算。

来源读取发生在计算阶段，DOM 写入、监听和计时等副作用放在动作阶段。动作中的额外响应式读取不增加依赖；需要持续跟随的输入应列入来源或在计算阶段读取。

动作返回清理函数时，Solid 在下次动作执行前及所属作用域退出时执行它：

```ts
const query = createState('搜索词')
createEffect(query, text => {
  const timer = setTimeout(() => {
    document.title = `搜索：${text}`
  }, 150)
  return () => clearTimeout(timer)
})
```

### 渲染阶段的副作用

`createRenderEffect` 使用相同的单 Source、来源 tuple、计算函数入口及优先级，共用来源归一化。来源已就绪时，默认首次动作同步执行；需要控制原生调度时，第三个 `EffectOptions` 参数原样透传，例如：

```ts
createRenderEffect(count, value => {
  document.title = `数量：${value}`
}) // 默认首次动作在调用返回前完成。

createRenderEffect(count, value => {
  document.title = `排队提交的数量：${value}`
}, { schedule: true }) // 使用原生选项控制首次排队。
```

内部 DOM 监听同样采用计算与动作两个阶段。Piv 的 style 与 HTML 字段由原生 mapArray 按 key 保留作用域，换源时由同一监听清理后提交，字段退出时释放。Piv 节点策略从当前声明图选择原始参与者，再求值累加；Kit 受控来源按字段缓存稳定惰性 Source，消费者不另复制一份值。

## Context

Foundation 直接导出 Solid 2 的 createContext、useContext 与 Context 类型。Context 自身是 JSX 提供组件，用 `<Context value={value}>` 包围子树；读取最近提供者，离开该子树恢复外层上下文。没有提供者时使用显式默认值，没有可用默认值则抛错；无 owner 的读取同样抛错，不静默返回默认值。KitContextRoot 是无默认值的原生 Context，直接保存节点。UIKitRoot 每个实例提供自己的独立根节点（isRoot: true），根无父级、业务名称或 payload；手工 KitContext 节点在初始化时连接父级。按名称或属性查询手工数据时，遇根结束，未命中返回 undefined，缺少手工根提供者则由原生抛错。无参的 Kit 实例查询使用自动提供的实例上下文。
