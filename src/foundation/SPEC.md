# Foundation

本目录定义 UIKit 的基础状态、响应式动作、上下文契约，并接入当前 Solid 运行时。使用这些能力的 Hooks、组件和示例从 UIKit 的入口导入，不直接引用 Solid。

- `createState/` 提供可读写的 State 和统一的 Source 读取入口，供业务传递来源或消费完成值。其 `async/` 承担 Promise 输入读取与节点的固定来源切片，State 的 then 委托 slice，标准异步输出统一为 Promise。[State 规范](./createState/SPEC.md)
- `createEffect.ts`：响应式动作、挂载、清理与显式提交入口。
- `context.ts`：原生 Context 提供与读取接入。
- `reactivity.ts`：库内部计算与 owner 作用域接入，不进入公开聚合出口。
- `render.ts`：渲染、根作用域、组件创建与 props 接入，保留底层调度、子树复用和惰性读取。
- `types.ts`：当前渲染运行时的类型桥接；仍沿用 Solid 类型，尚未消除类型契约对运行时的依赖。
- `index.ts`：基础状态、Effect、Context 与原生 Loading/Errored 的公开出口；包根公开 render、For、Show、createComponent 与 JSX 类型供应用挂载和组合渲染，渲染完整能力随所属模块导出，getOwner、runWithOwner、untrack、createMemo 接入仅留在内部 reactivity.ts。

`state`、`withDefault` 与 `val` 属于 `createState/`。withDefault 表达给来源补默认值，直接复用 state 的 defaultValue 配置。state 表达取得、跟随和展示计算，createState 表达主动创建受控根节点；二者都保留完整 State 能力，按只读方式使用属于调用约定。Capabilities 在这些工具之上提供值匹配、快照等领域组合。

`createRoot` 从渲染入口公开，沿用原生根作用域契约；脱离组件生命周期管理资源时，调用方负责调用其 dispose。`flush` 留在响应式动作入口，测试或宿主需要观察已提交结果时可显式调用，不以此替代业务动作的正常调度。`createComponent` 同样从渲染入口公开，保留组件求值与作用域行为；不建立另一套组件或状态协议。

## 框架导入边界

本目录是 UIKit 与 Solid 运行时之间的唯一接入层。`src/foundation/` 之外的逻辑与业务代码（含示例）不得直接 import 或 export `solid-js`、`@solidjs/web` 及其任何子路径，类型导入同样收口到本目录。上层依据 UIKit 契约取得状态、渲染、生命周期与上下文能力，Foundation 负责与框架真实语义对接。

公开能力经 `@/foundation` 导入。内部原生计算、owner 和 untrack 经 `@/foundation/reactivity` 导入。测试可按验证需要直接引用 Solid，测试不受业务导入边界限制。第三方 JSX 模块扩展由 `types/htmlPopover.d.ts` 承担。

`jsxImportSource` 等编译配置及构建产物中自动生成的运行时引用属于构建桥接；它们不授予 Foundation 外源码直接导入框架的权限。

当前接入 Solid 2。组件迁移的验收范围为 Button，其余组件与工具的已知差异见 [Solid 2 迁移计划](../../docs/plans/2026-10-20-Solid2迁移.md)。

`createEffect` 优先直接接收单个 Source，多个独立来源使用 tuple，无法自然表达时才使用 compute 函数。计算阶段读取依赖并产出数据，动作阶段的额外读取不增加依赖，动作返回的清理由 Solid 在下次动作前及卸载时执行。内部 DOM 监听同样采用原生两阶段；Piv 的 style 与 HTML 字段由原生 mapArray 按 key 保留作用域，换源时由同一监听清理后提交，字段退出时释放。

内部 `createRenderEffect` 使用相同三入口与优先级，共用一处来源归一化；默认首次动作同步完成，原有第三个原生选项参数继续透传。Piv 节点策略从当前声明图选择原始参与者，再求值累加；Kit 受控来源按字段缓存稳定惰性 Source。真实节点消费者在自己的持续计算中读取结果，不另复制一份值。

`onMount` 对接原生 `onSettled`，动作中的读取不建立依赖，返回的清理由 Solid 管理。响应式计算应在构建阶段登记，不在挂载动作内创建，也不保存和恢复构建阶段的 owner。三种入口登记的清理统一作为动作执行：原生运行时仍拥有清理的时机、顺序和次数，Foundation 只在执行回调时使用原生无 owner 上下文，避免清理旁读订阅触发销毁的计算，并允许公布资源已释放的状态。普通计算中的 State 写入限制不变；DOM ref 在构建阶段同步登记仍使用局部许可，保留 ref 先于 children/mount 的顺序。

## Context

Foundation 直接导出 Solid 2 的 createContext、useContext 与 Context 类型。Context 自身是 JSX 提供组件，用 `<Context value={value}>` 包围子树；读取最近提供者，离开该子树恢复外层上下文。没有提供者时使用显式默认值，没有可用默认值则抛错；无 owner 的读取同样抛错，不静默返回默认值。KitContextRoot 是无默认值的原生 Context，直接保存节点。宿主 App 每次渲染提供自己的唯一根节点（isRoot: true），根无父级、业务名称或 payload；普通 KitContext 节点在初始化时连接父级。祖先查询遇根结束，未命中返回 undefined，缺少根提供者则由原生抛错。
