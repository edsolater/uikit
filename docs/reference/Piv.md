# Piv 与通用 Props

`Piv` 从 `@edsolater/uikit` 导入，创建一个真实元素。用现成组件表达动作、输入、布局和内容。需要直接控制某个原生节点时，再选择 Piv。Kit 组件都可以声明通用字段。字段的取值范围由组件类型描述，生效方式取决于组件用途和实际宿主。

跨组件常用名称的含义与职责见 [Kit 公约的共同词汇](../guide/Kit公约.md#常用-props-的共同词汇)，本页说明 Piv 的具体输入与生效方式。

## 结构、内容与外观

| 字段 | 接受什么 | 生效方式 |
| --- | --- | --- |
| `as` | 受支持的原生标签或标签 Source，例如 `section`、`label`、`button` | 默认 `div`。首次实际创建时确定标签，此后保留原标签。使用前遵守[组件 `as` 使用规则](../guide/组件as使用规则.md) |
| `wrapOutside` | 接收宿主元素并返回 JSX 的函数或其 Source | 首次创建时包裹宿主，外层与宿主一起显隐，`domRef` 仍指向宿主 |
| `if` | 布尔值或布尔 Source | 省略时直接创建。声明后等条件首次为真才创建，之后显隐复用同一元素及子内容 |
| `children` | JSX、文本、数字、`bigint`、`symbol` 或整个内容的 Source | 在实际渲染处读取并更新。原生空元素没有正文子内容 |
| `id` | 标识或标识列表，也可传整体 Source | 写入真实节点的 ID |
| `label` | 实例名称、名称列表或 Source | 非空名称以空格连接，作为低优先级 `aria-label`。UIKit 组件也用它显示实例名称 |
| `class` | 字符串、列表、条件类名对象或 Source | 按来源合并类名，可用 `class={{ selected }}` 表达条件类 |
| `style` | CSS 声明对象、列表或 Source | 处理底层 CSS 字段。使用组件时优先选择其默认样式和公开 `$` 配置 |

`if` 表达存在条件，适合访问权限或数据可用性这类通常稳定的条件。频繁的交互显隐请选有对应行为的组件或能力。条件为假会把节点移出文档，已挂接的字段和事件仍可保留，Source 可以继续更新。专用输入和复用规则见 [组件目录](Components.md)。

## HTML 属性、事件和引用

| 字段 | 常见写法 | 消费边界 |
| --- | --- | --- |
| `htmlProps` | `htmlProps={{ title, 'aria-live': 'polite', 'data-state': status }}` | 支持字段 Source 和对象列表，显式 `aria-label` 优先于 `label`。用 `attr:`、`prop:` 可指定走 attribute 或 DOM property |
| `on` | `on={{ click: ({ event, element }) => ... }}` | 回调接收包含原生事件和节点的对象。也接受事件二元组、监听描述对象和声明列表 |
| `domRef` | `domRef={element => { ... }}` | 初始节点字段绑定后交付真实元素。可返回清理函数，换接、清空或实例退出时调用。节点交付时不一定已连到文档 |
| 组件的 `ref` | `<Button ref={receiveButton} />` | 交付组件 Controller。Piv 的 DOM 引用使用 `domRef`，组件引用的用法见 [Props 与 Controller](../guide/组件Props与Controller状态.md#正常使用与特殊干预) |

以下例子用 Piv 声明查询区的原生语义、关联 ID 和存在条件。区内的原生按钮直接用 Piv 声明事件与节点引用。通常的业务按钮可以直接使用 Button。

```tsx
import { Piv, createDomRef, createState, type Source } from '@edsolater/uikit'

export function TrackingPanel(props: { canRead: Source<boolean> }) {
  const count = createState(0)
  const [refresh, receiveRefresh] = createDomRef<HTMLButtonElement>()

  return (
    <Piv as="section" id="tracking" label="订单查询" if={props.canRead}>
      <Piv
        as="button"
        htmlProps={{ type: 'button', 'aria-controls': 'refresh-count' }}
        on={{ click: () => { count.set(value => value + 1) } }}
        domRef={receiveRefresh}
      >
        更新查询
      </Piv>
      <Piv as="p" id="refresh-count" htmlProps={{ 'aria-live': 'polite' }}>
        {count}
      </Piv>
      <Piv as="button" htmlProps={{ type: 'button' }} on={{ click: () => refresh.focus?.() }}>
        聚焦查询按钮
      </Piv>
    </Piv>
  )
}
```

## 补充声明与 Plugin

| 输入 | 用途 | 例子 |
| --- | --- | --- |
| 直接 Props | 当前调用明确提供的字段 | `label="当前内容"` |
| `shadowProps` | 一份或多份补充字段，适合上层组件转交 | `shadowProps={{ htmlProps: { title: '订单说明' } }}` |
| `use` | 已配置的 Plugin、单个能力结果、[接收 Props Promise 代理的函数](Plugin.md#用最终-props-配置插件)或这些条目的数组 | `use={hoverable()}` |

`domRef` 的列表项也可以直接传 Source，例如 `domRef={[receive, props.inputRef]}`。节点按当前回调换接，单项清空时其余引用保持绑定。

`on`、`domRef`、`shadowProps` 与 `use` 也可以传入整体 Source。前两者由节点绑定读取，后两者由声明工具展开。普通字段优先采用直接声明。补充声明的数组按后项优先，class 等节点累加字段按各自的合并规则消费。子内容由直接 Props 提供。首次渲染确定字段与来源位置，之后更新已声明字段的值。需要先保留空值再设置时，在创建时显式声明该字段。

上层 Kit 读取过的字段需要显式再次提供，才能继续传给内部节点。只接入已配置的能力时见 [Plugin 使用参考](Plugin.md#宿主接入与字段消费)，定义自己的组件时见 [Kit 使用参考](Kit.md#调用与字段消费)。

## 继续查阅

- [JSX 中使用 State 与 Source](../guide/JSX与State的简洁写法.md)说明哪些字段可直接传来源，以及何时需要 `val`。
- `PivProps<Tag>` 可从包根导入。标签、补充声明和原生字段的具体类型见 [PivProps](../../src/components/Piv/Component.tsx) 及 [DOM 字段](../../src/components/Piv/Dode.tsx)。
