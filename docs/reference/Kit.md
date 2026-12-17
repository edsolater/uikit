# Kit 使用参考

`kit` 定义一个具有独立界面身份的组件，接入结构标记、字段协议、根样式和实例控制。组件决定呈现什么，Piv 负责创建真实节点并消费节点声明。已有组件的节点能力可通过 [Plugin](Plugin.md) 接入。

UIKit 组件、项目本地组件和业务组合均通过此入口定义。`ComponentIdentityMarker` 仅由 `kit()` 内部使用，组件作者和使用方不得直接导入、调用或手工包裹。需要组件身份时使用 `kit()`，不另建标记包装。App 仍可通过公开的 `ComponentIdentityMarkerStructureViewTrigger` 开关结构查看。

包根暂时保留旧的 Marker 导出，供尚未迁移的项目继续运行。新代码统一通过 `kit()` 建立身份。

以下入口从包根 `@edsolater/uikit` 导入。组合现有组件时，按 [组件嵌套](../guide/组件嵌套.md) 选择内容和承载关系。

设计组件默认、语义输入和样式入口前，先读 [Kit 公约](../guide/Kit公约.md)：调用方组织信息，组件承担呈现。常用字段的含义与边界见[共同词汇](../guide/Kit公约.md#常用-props-的共同词汇)，本页继续说明定义机制。

## 定义组件

关于框架和组件各自负责哪些声明、类型检查到哪一步，见 [Kit 设计专题](../../src/components/tools/kit/docs/reference--Kit设计.md)。

普通组件和泛型组件都直接导出一次 `kit(options, render)` 的返回值。普通组件写 `kit<Props, typeof definition>`，Controller 从 Props 的 `ref` 取得。有样式 Token 时再传第三个泛型。泛型组件优先把业务泛型直接写在 render 上。

组件作者只定义输入和自身提供的能力。Kit 负责生成完整调用签名、关联实例集合和样式 Token。禁止手写 `XxxComponent`、用嵌套工厂或类型断言拼装返回值，也不要在组件中声明登记机制或另列集合要排除的字段。需要引用完整组件类型时使用 `typeof 组件名`。

以 [Loop](../../src/components/kits/Loop/Loop.tsx) 为例，render 直接接收 `LoopProps<Item>`。调用方从 `each` 推导条目类型，内容工厂和实例 `ref` 共享该类型。选项 `controllerChildren: false` 让 Loop 自行向工厂提供条目和索引。普通组件省略该选项，Kit 便向函数式子内容提供当前实例的 Controller。详见[函数式 children 的调用权](../../src/components/tools/kit/docs/函数式children的调用权.md)。

| 公开入口 | 填写什么 | 得到什么 |
| --- | --- | --- |
| `KitProps<Config>` | 可选的 `$styleConfig`、`controller`、`domTag`。可以省略整个 Config（`KitPropsConfig`） | 公共 Piv 输入、结构查看选项、样式配置和组件 `ref`。缺省为无具体样式字段、通用控制形状和 `div` |
| `KitPropDefinition<Own>` | 自有字段与读取模式，允许覆盖公共同名字段 | 完整字段表的类型。运行时以 `{ ...kitPropDefinition, ...ownDefinition }` 合成，包含可选字段 |
| `KitController<Config>` | `props` 和可选的 `controllerMembers` | 实例 `props(key)` 和组件主动交付的业务成员。读取模式只在构造时提供 |
| `KitComponent<Config>` | `props`、`controller`，以及可选的 `$styleTokens`（`KitComponentConfig`） | 组件调用签名和集合查询所需的类型信息，根样式配置字段也可直接作为同名属性传入 |
| `KitInputProps<Props, Controller>` | 现有 Props，以及需要时显式指定的 Controller | Kit 生成调用签名时使用的公共输入模型。省略 Controller 时从 Props 的 `ref` 类型取得 |
| `KitGenericProps`、`KitKeyedProps` | 兼容尚未迁移的旧定义，已标记弃用 | 新组件优先直接在 render 上声明条目或行列泛型 |

`KitOptions<Config>` 的具名类型输入为 `props`、`propDefinition` 和可选的 `$styleTokens`，见 `KitOptionsConfig`。实际传入 `kit` 的定义对象填写以下字段。

| 定义字段 | 是否必填 | 用途 |
| --- | --- | --- |
| `name` | 必填 | 组件固定身份，交给结构查看和核心上下文 |
| `propDefinition` | 必填 | 普通组件使用完整表。直接在 render 上声明泛型时传自有字段表，由 Kit 补入公共定义。自有表中不写 `ref` |
| `controllerChildren` | 可选 | 只有自有字段表入口可填 `false`，由组件调用业务工厂。完整表入口只接受 `true` 或省略。兼容期内，含 `ref` 的完整表省略此项时，仍按原有的 `children: 'only-through-prop'` 跳过通用回调 |
| `componentDescription` | 可选 | 定义端职责说明。实例业务名称用 `label`，由 Piv 转成原生无障碍名称 |
| `variantGroups` | 可选 | 互斥分组的 `groupName` 和 `candidates`，供受控输入建立缺省分组来源 |
| `$styleConfig` | 可选，须有对应的 Props 配置契约 | 解释当前根实际消费的样式字段，可以只提供根使用的子集 |
| `$styleTokens` | 可选，仅完整表入口 | 将声明的 Token 集合原样交给 `getControllers(Component).style` |

实例创建时执行一次 `render(props, context)`。动态值在实际消费位置读取。`props` 已按定义归一，组件 `ref` 由 Kit 交付。上下文类型为 `KitComponentContext<Members>`。

组件按用途选择模板根，用 Piv 声明原生语义节点，也可以组合负责当前用途的承载组件。Kit 负责当前组件的 Controller 和身份。下方 SaveStatus 直接用 Piv 显示一个值。

| 上下文成员 | 使用时机 | 结果 |
| --- | --- | --- |
| `name` | 核心需要引用定义身份时 | 可作为 Piv 根的 class，与结构查看共享同一个名称 |
| `exposeController(members)` | 组件有自有业务能力时，在读取子内容前调用 | 把 `members` 自身声明的成员加入已有的实例 Controller |
| `onCleanup(cleanup)` | 建立归本实例所有的资源时 | 退出时执行清理。从事件回调登记时也归创建该上下文的实例 |

### 示例

保存状态由调用方声明，组件将状态来源交给 Piv 显示。此处用组件 ref 演示一次实例输入干预。

```tsx
import {
  Button,
  Piv,
  createRef,
  kit,
  kitPropDefinition,
  type KitController,
  type KitPropDefinition,
  type KitProps,
  type Source,
} from '@edsolater/uikit'

type SaveStatusProps = KitProps<{ controller: SaveStatusController }> & {
  status: Source<'待保存' | '已保存'>
}

const saveStatusPropDefinition = {
  ...kitPropDefinition,
  status: 'source',
} satisfies KitPropDefinition<{ status: 'source' }>

type SaveStatusController = KitController<{
  props: SaveStatusProps
}>

const SaveStatus = kit<SaveStatusProps, typeof saveStatusPropDefinition>(
  {
    name: 'SaveStatus',
    componentDescription: '显示保存状态',
    propDefinition: saveStatusPropDefinition,
  },
  (props, { name }) => (
    <Piv shadowProps={props} class={name}>
      {props.status}
    </Piv>
  ),
)

function SaveStatusExample() {
  const [status, receiveStatus] = createRef<SaveStatusController>()
  return (
    <>
      <SaveStatus status="待保存" ref={receiveStatus} />
      <Button onClick={() => { status.props?.('status').set('已保存') }}>
        确认保存
      </Button>
    </>
  )
}
```

## 调用与字段消费

| 调用入口 | 供应什么 | 由谁消费 |
| --- | --- | --- |
| 直接 Props | 业务输入、节点输入、`children` 和组件 `ref` | 组件核心消费业务字段，Kit 交付 ref，Piv 消费交接到根的节点字段 |
| `shadowProps` | 对象或对象数组，补充组件或节点字段 | 组件与 Piv 共用声明交接，直接 Props 在合并中优先 |
| `use` | 一个已配置 Plugin、含 `plugin` 的结果，或它们的数组 | 接入已收集的声明，Plugin core 已在配置时运行 |

直接调用保留业务必填项。显式提供补充来源时，可以由该来源供应业务字段，调用方负责实际提供所需值。`children` 和组件 `ref` 仍由直接输入提供。

第一次渲染确定字段名和来源位置，之后更新已经声明的字段值。显式 `undefined` 也算声明。核心读取字段后，同层可继续读取，下一层自动接收尚未消费的声明。需要下层继续使用该值时显式交付结果。通常以 `<Piv shadowProps={props}>` 转交公共节点输入，以 `{props.children}` 提供本组件渲染的内容。节点属性的累加与覆盖规则见 [Piv 的补充声明](Piv.md#补充声明与-plugin)。

### 字段读取与写权限

[`controller.props(key)` 的设计范围](../../src/components/tools/kit/docs/Controller的输入边界.md)是当前组件对外声明的输入。Piv 等下游展开、合并或转换后的属性由消费端管理。

已确认但尚未实现的设计中，每个实例的每个可控字段都有[独立且稳定的 State 对象](../../src/components/tools/kit/docs/本地State的创建时机.md)，也允许[写入创建时省略的可控字段](../../src/components/tools/kit/docs/省略字段的首次写入.md)。多个字段接收同一份可写 State 时，各自的 `set` 会[转接给同一个目标](../../src/components/tools/kit/docs/已有State的写入语义.md)。

以下表格和说明描述当前实现。

| 字段模式 | 核心取得 | Controller 查询已声明字段 |
| --- | --- | --- |
| `source` | 稳定的 State，交给实际消费点取值 | 可写 State |
| `tracked-value` | 当前值，本次读取收集响应依赖 | 可写 State |
| `untracked-value` | 当前值，本次读取不收集响应依赖 | 可写 State |
| `only-through-prop` | 上游原声明，保留 Source 或回调本身 | 返回 State，调用 `set` 时抛出 `TypeError` |

普通声明路径直接消费归一后的声明。`source` 字段仍交付稳定 State，由终端取值。

同一实例按键重复查询取得同一个 State。缺席且无缺省来源的字段读取为 `undefined`，对这类字段或只读字段写入会抛错。写入作用于当前实例，上游来源仍可继续更新。对于 class、style、htmlProps 等累加字段，写入改的是本层直接贡献，字段原有合并规则继续适用。公共类型 `PropDefinition`、`PropsDefinition<Props>`、`ControlledProps<Props, Definition>` 和 `ControllerProps<Props>` 对应模式、完整字段表、核心视图和按键访问器。

## 实例、引用与集合

| 获取方式 | 交付内容 | 生命周期 |
| --- | --- | --- |
| 创建时提供组件 `ref` | 当前实例的 Controller | 换接收器交付同一个对象。接收器返回的清理函数在换接、清空或退出时执行 |
| 直接提供通用函数式 `children` | 消费子内容时传入同一个 Controller | Loop 等自有子内容工厂继续使用各自参数 |
| `useKitContext(Component)` | 最近同定义祖先的实例上下文 | `controller` 是直接成员，未找到时返回 `undefined` |
| `useController(Component)` | 最近同定义祖先的 Controller | 等价于 `useKitContext(Component)?.controller`，从包根导入 |
| `useKitContext()` / `useController()` | 最近的 Kit 实例上下文或 Controller | 找不到 Kit 实例时返回 `undefined`。需要组件特有的成员或字段类型时，传入组件定义 |
| `useHeadingLevel()` | 当前内容块的标题层级 | 富标题组件复用 Heading 的自动层级，读取最近 Content，独立使用为一级，最高六级。普通标题直接使用 Heading 或 Title |
| `useNestingLevel(Component, level)` | 当前实例解析后的数字层级 | 在渲染函数中登记。省略或传 `auto` 时继承同定义祖先的层级并加一，见[组件的嵌套层级](../../src/components/tools/kit/kitContext.spec.md#组件的嵌套层级) |
| `domRef` | 实际 HTMLElement 或对应标签类型的节点 | 由 Piv/Dode 在节点首次创建时接入，按节点声明和作用域清理 |
| `getControllers(Component)` | 当前登记的存活实例，可遍历并访问共同成员 | 创建时通过 ref 或通用函数式子内容登记。清空组件 ref 后仍在集合，卸载时退出 |

每个 Kit 实例默认拥有 Controller。`props(key)` 按字段取得控制视图。用于 `ref` 和通用函数子内容的批量登记在创建时确定，晚到的 `ref` 不改变登记范围。`ControllerRegistry<Config>` 描述集合形状，Config（`ControllerRegistryConfig`）的 `controller` 决定实例成员，`$styleTokens` 决定是否有 `.style`。

从 `@edsolater/uikit` 导入 `getControllers`。传入同一个组件函数会取得同一份实时集合，组件同名也不会共享集合。用 `getControllers(SaveStatus).length` 查看已登记的实例数，用 `getControllers(SaveStatus).forEach(instance => instance.props('status').set('已保存'))` 批量更新它们。这些实例都已声明必填的 `status`。泛型组件的集合只提供基础 Controller 类型。需要操作具体字段时，优先通过实例 `ref` 获取精确类型。详见[泛型调用与实例集合](../guide/组件Props与Controller状态.md#泛型调用与实例集合)。

## 样式配置

| 使用位置 | API | 行为 |
| --- | --- | --- |
| 调用方 | `<Flex $col $gap="1rem">` | 直接表达通常的实例配置 |
| 调用方 | `$styleConfig`（`KitStyleConfigProps<Config>`） | 支持整个配置及字段 Source，字段与直接属性同名。显式对象同名字段优先，即使该值为 `undefined` |
| 组件定义 | `options.$styleConfig` | 根样式解释声明，按最终值调用 `Token.set`，交给真实根应用实例覆盖。清空撤销覆盖，共享默认值保持 |
| 组件定义 | `options.$styleTokens` | 提供组件的 Token 命名空间，可从 `getControllers(Component).style` 查询 |

写组件样式时，值域由组件声明，用公共 `StyleConfig<Config>` 校验解释表。普通字段提供函数，静态布尔快捷可以提供目标映射。内部区域有自己的解释位置。见 [样式配置约定](../guide/组件Props与Controller状态.md#样式配置与原生样式)与 [结构查看](../guide/组件结构查看.md)。

领域入口见 [Kit](../../src/components/tools/kit/index.ts) 和 [字段协议](../../src/components/tools/propDefinition.ts)。
