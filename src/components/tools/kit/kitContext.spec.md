# KitContext 使用与设计规范

KitContext 在组件树中建立具名祖先链，供后代读取共享数据。它不收集子节点，也不向父组件注册子组件。

[kitContext.tsx](kitContext.tsx) 建立作用域、提供实例并查找上下文。[controller.ts](controller.ts) 通过实例上下文取得 Controller。[nestingLevel.ts](nestingLevel.ts) 在同一实例链上推导并登记层级。

## Kit 自动提供的实例上下文

每个 Kit 自动提供 `context.controller`，与通过 `ref` 或通用函数式 `children` 取得的是同一个对象。`useKitContext()` 读取当前可见的最近 Kit 实例上下文，传入组件定义时沿祖先链找最近的匹配。`useController()` 和 `useController(Component)` 读取对应上下文的 `controller`。没有匹配实例时返回 `undefined`。需要组件特有的成员或字段类型时，传入组件定义。独立 Kit 同样提供实例上下文，UIKitRoot 为其子树开启独立的查找范围。

手工 `<KitContext>` 提供的 `payloads` 通过名称或属性查询，其具名节点和原生缺根协议见下文。

## 组件的嵌套层级

`useNestingLevel(Component, level)` 在该 Kit 的渲染函数中调用。`level` 可以是数字或 `auto`，省略时按 `auto` 处理。自动值从当前实例的父节点起查找最近一个同定义、已登记层级的祖先，在它的最终层级上加一。没有这样的祖先时从 1 开始。

Hook 在返回数字之前把结果登记到当前 Kit 实例，后代因此读取的是解析后的层级。组件可以用 `KitOptions.maxNestingLevel` 为自己的层级设置上限。登记只随当前实例及其子树存在，查找沿用 UIKitRoot 划定的边界。

## 根与普通节点

KitContextRoot 是无默认值的原生 Solid Context，直接保存 KitContextNode。UIKitRoot 在每个实例内部创建根节点，并将它作为 value 提供给后代；普通应用无需自行准备提供者。底层直接使用 KitContextRoot 时，传入的 value 本身就是根。嵌套 UIKitRoot 提供新的独立根，查询不跨越该边界。

节点用 isRoot 区分：根只有 `isRoot: true`，没有 parent、业务 name 或 payloads；普通节点具有 `isRoot: false`、name、parent 和 payloads。缺少 Context 提供者时按原生契约抛错，不自动创建根或返回空值。

```mermaid
flowchart LR
  Inner["普通节点 Inner"] -->|parent| Outer["普通节点 Outer"]
  Outer -->|parent| App["UIKitRoot 提供的根节点"]
```

## 初始化与作用域

KitContext 初始化时读取当前父级、name 与 payloads 引用，创建稳定节点并提供给 children。后续 props 的字段替换不会自动更新这些节点字段；payloads 内部可以携带 State 等响应式能力，其自身更新仍按原契约传播。

上下文沿原生 children 作用域生效，嵌套提供者结束后恢复外层上下文，子树卸载时其作用域结束。任意 payload 资源不会因此自动释放，资源仍由创建它的主体登记清理。

## 祖先查询

useKitContext 从当前可见节点向上查询，返回第一个匹配节点的 payloads：

| 调用                            | 匹配条件                      |
| ------------------------------- | ----------------------------- |
| `useKitContext({ target })`     | name 与 target 相等           |
| `useKitContext({ payloadKey })` | payloadKey 存在于 payloads 中 |

查询到当前根即停止；根不参与业务数据匹配，未找到返回 undefined。读取必须处于原生上下文作用域内；查询未命中与缺少提供者是不同情况。

## 父组件提供能力，子组件使用能力

以下 Card 和 CardHeading 是演示组件。Card 将修改标题的能力放入 payloads，CardHeading 按名称找到它，用 Effect 同步标题来源，结束本轮动作时清空标题。数据变化来自显式调用 setTitle；读取上下文本身不会登记 CardHeading，也不会让 Card 自动获知子组件是否存在。

```tsx
import {
  KitContext,
  UIKitRoot,
  Piv,
  createEffect,
  createState,
  useKitContext,
  val,
  type State,
} from '@edsolater/uikit'

interface CardPayloads {
  setTitle(text: string | undefined): void
}

function App() {
  const text = createState('账户')
  return (
    <UIKitRoot>
      <Card>
        <CardHeading text={text} />
      </Card>
    </UIKitRoot>
  )
}

function Card(props: { children?: any }) {
  const title = createState<string | undefined>(undefined)
  const payloads: CardPayloads = {
    setTitle: text => {
      title.set(text)
    },
  }
  return (
    <KitContext name="Card" payloads={payloads}>
      <Piv class="card">
        <h2>{val(title, '未设置标题')}</h2>
        {props.children}
      </Piv>
    </KitContext>
  )
}

function CardHeading(props: { text: State<string> }) {
  const card = useKitContext<CardPayloads>({ target: 'Card' })
  createEffect(props.text, text => {
    card?.setTitle(text.trim())
    return () => {
      card?.setTitle(undefined)
    }
  })
  return <span>{val(props.text)}</span>
}
```

Effect 直接订阅 text 这一来源，在动作阶段调用父级能力；每轮新动作执行前清理上一轮；CardHeading 卸载时执行本轮清理。

组件与能力的关系决定查询方式。已知要操作某个具名提供者时按 `target` 查找。只要求某种共享能力时按 `payloadKey` 查找。

```ts
const card = useKitContext<CardPayloads>({ target: 'Card' })
const titleOwner = useKitContext<CardPayloads>({ payloadKey: 'setTitle' })
```

payloadKey 是属性名，不是匹配函数；泛型只描述预期 payload 类型，不做运行时类型校验。若没有对应祖先，返回 undefined，由调用方决定是否执行可选动作。
