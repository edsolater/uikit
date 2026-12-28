# Kit 使用参考

`kit` 定义一个具有独立界面身份的组件，接入结构标记、输入来源、根样式和实例控制。组件决定呈现什么，Piv 负责创建真实节点并消费节点声明。已有组件的节点能力可通过 [Plugin](Plugin.md) 接入。

UIKit 组件、项目本地组件和业务组合均通过此入口定义。`ComponentIdentityMarker` 仅由 `kit()` 内部使用，组件作者和使用方不得直接导入、调用或手工包裹。需要组件身份时使用 `kit()`，不另建标记包装。App 仍可通过公开的 `ComponentIdentityMarkerStructureViewTrigger` 开关结构查看。

以下入口从包根 `@edsolater/uikit` 导入。组合现有组件时，按 [组件嵌套](../guide/组件嵌套.md) 选择内容和承载关系。

设计组件默认、语义输入和样式入口前，先读 [Kit 公约](../guide/Kit公约.md)：调用方组织信息，组件承担呈现。常用字段的含义与边界见[共同词汇](../guide/Kit公约.md#常用-props-的共同词汇)，本页继续说明定义机制。

## 定义组件

关于框架和组件各自负责哪些声明、类型检查到哪一步，见 [Kit 设计专题](../../src/components/tools/kit/docs/reference--Kit设计.md)。

普通组件和泛型组件都直接导出一次 `kit(options, render)` 的返回值。普通组件写 `kit<Props>`，Controller 从 Props 的 `ref` 取得。泛型组件优先把业务泛型直接写在 render 上。

组件作者只定义输入和自身提供的能力。组件作者在 `KitProps` 的 `props` 中写业务完成值。Kit 只给顶层字段加上 `Source`，按定义保留消费时的必填性。调用签名使用 `Partial<XxxProps>`，所有输入均可省略，已提供的值仍须符合声明。用返回的组件函数身份关联实例集合。禁止手写 `XxxComponent`、用嵌套工厂或类型断言拼装返回值，也不要在组件中声明登记机制或另列集合要排除的字段。需要引用完整组件类型时使用 `typeof 组件名`。

以 [Loop](../../src/components/kits/Loop/Component.tsx) 为例，render 直接接收 `LoopProps<Item>`。调用方从 `each` 推导条目类型，内容工厂和实例 `ref` 共享该类型。选项 `controllerChildren: false` 让 Loop 自行向工厂提供条目和索引。普通组件省略该选项，Kit 便向函数式子内容提供当前实例的 Controller。详见[函数式 children 的调用权](../../src/components/tools/kit/docs/函数式children的调用权.md)。

| 公开入口 | 填写什么 | 得到什么 |
| --- | --- | --- |
| `KitProps<Config>` | 业务组件声明 `props`、`controller`，按需指定 `$styleConfig`、`domTag`。直接输入和 `shadowProps` 都可以声明通用字段，组件按用途决定哪些字段生效 | Piv 公共输入、补充声明、结构查看、样式快捷字段、ref 与通用函数式 children。默认宿主为 div |
| `KitController<Config>` | `props` | 框架提供实例 `props(key)`，业务接口继承后直接声明自己的成员 |

普通内容需要限定值域时，在 `KitProps` 的配置里声明 `children: string` 或 `children?: JSX.Element`。必填性只描述消费要求，外部仍可省略。通用回调由 Kit 提供组件的 Controller。Loop 和 Tabs 在 `props.children` 中声明工厂 并关闭通用回调。

`KitOptions<Props>` 使用组件输入确定互斥分组的候选字段。实际传入 `kit` 的定义对象填写以下字段。

| 定义字段 | 是否必填 | 用途 |
| --- | --- | --- |
| `name` | 必填 | 组件固定身份，交给结构查看和核心上下文 |
| `controllerChildren` | 可选 | 默认由 Kit 将 Controller 传给函数式子内容。业务内容工厂填 `false`，由组件自行调用 |
| `componentDescription` | 可选 | 定义端职责说明。实例业务名称用 `label`，由 Piv 转成原生无障碍名称 |
| `variantGroups` | 可选 | 互斥分组的 `groupName` 和 `candidates`，供受控输入建立缺省分组来源 |
| `$styleConfig` | 可选，须有对应的 Props 配置契约 | 解释当前根实际消费的样式字段，可以只提供根使用的子集 |

实例创建时执行一次 `render(props, context)`。动态值在实际消费位置读取。`props` 已按定义归一，组件 `ref` 由 Kit 交付。上下文类型为 `KitComponentContext<Members>`。

组件按用途选择模板根，用 Piv 声明原生语义节点，也可以组合负责当前用途的承载组件。Kit 负责当前组件的 Controller 和身份。下方 SaveStatus 直接用 Piv 显示一个值。

| 上下文成员 | 使用时机 | 结果 |
| --- | --- | --- |
| `name` | 核心需要引用定义身份时 | 可作为 Piv 根的 class，与结构查看共享同一个名称 |
| `addController(members)` | 组件有自有业务能力时，在读取子内容前调用 | 每次可提交一部分自有业务成员，类型须匹配已声明的成员。后登记覆盖，撤回后恢复 |
| `onCleanup(cleanup)` | 建立归本实例所有的资源时 | 退出时执行清理。从事件回调登记时也归创建该上下文的实例 |

### 示例

保存状态由调用方声明，组件将状态来源交给 Piv 显示。此处用组件 ref 演示一次实例输入干预。

```tsx
import {
  Button,
  Piv,
  createRef,
  kit,
  type KitController,
  type KitProps,
} from '@edsolater/uikit'

type SaveStatusProps = KitProps<{
  controller: SaveStatusController
  props: {
    /** 必填。当前保存进度。 */
    status: '待保存' | '已保存'
  }
}>

type SaveStatusController = KitController<{
  props: SaveStatusProps
}>

const SaveStatus = kit<SaveStatusProps>(
  {
    name: 'SaveStatus',
    componentDescription: '显示保存状态',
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

业务必填表示消费时需要该值。Kit 不检查补充输入是否齐全，也不替缺失值编造默认值。Loop 的 `each`、Database 的 `data`、Select 的 `options` 和 TextArea 的 `value` 在对应消费位置仍有缺失检查。空数组和空字符串是有效输入。 `children` 和 `ref` 由调用方直接提供。

第一次渲染确定字段名和来源位置，之后更新已经声明的字段值。显式 `undefined` 也算声明。核心读取字段后，同层可继续读取，下一层自动接收尚未消费的声明。需要下层继续使用该值时显式交付结果。通常以 `<Piv shadowProps={props}>` 转交公共节点输入，以 `{props.children}` 提供本组件渲染的内容。节点属性的累加与覆盖规则见 [Piv 的补充声明](Piv.md#补充声明与-plugin)。

### 字段读取与写权限

[`controller.props(key)` 的设计范围](../../src/components/tools/kit/docs/Controller的输入边界.md)是当前组件对外声明的输入。Piv 等下游展开、合并或转换后的属性由消费端管理。

每个实例的每个可控字段都有[独立且稳定的 State 对象](../../src/components/tools/kit/docs/本地State的创建时机.md)，也允许[写入创建时省略的可控字段](../../src/components/tools/kit/docs/省略字段的首次写入.md)。多个字段接收同一份可写 State 时，各自的 `set` 会[转接给同一个目标](../../src/components/tools/kit/docs/已有State的写入语义.md)。

Kit 对业务字段和公共字段统一交付 Source。转交时保留来源，取值时由消费者选择 `val` 或 `untrack(() => val(...))`。例如，Dode 创建元素时只取一次标签值，显隐条件则在响应式位置持续读取。可选回调写成 `val(props.onChange)?.(checked)`。

同一实例按键重复查询取得同一个 State。省略且没有缺省来源的字段初次读到 `undefined`，可控字段支持首次写入。业务回调和内容工厂可用 `set(() => nextCallback)` 替换。Kit 自己交付实例的 `ref` 只允许上游提供，写入会抛错。对于 class、style、htmlProps 等累加字段，写入改的是本层直接贡献，字段原有合并规则继续适用。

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

每个 Kit 实例默认拥有 Controller。`props(key)` 按字段取得控制视图。用于 `ref` 和通用函数子内容的批量登记在创建时确定，晚到的 `ref` 不改变登记范围。集合复用 FNKit 的 `VirtualBatchAccessor`，成员类型从组件的 `ref` 取得。

从 `@edsolater/uikit` 导入 `getControllers`。传入同一个组件函数会取得同一份实时集合，组件同名也不会共享集合。用 `getControllers(SaveStatus).length` 查看已登记的实例数，用 `getControllers(SaveStatus).forEach(instance => instance.props('status').set('已保存'))` 批量更新它们。登记本身不保证本层提供了 `status`。泛型组件的集合只提供基础 Controller 类型。需要操作具体字段时，优先通过实例 `ref` 获取精确类型。详见[泛型调用与实例集合](../guide/组件Props与Controller状态.md#泛型调用与实例集合)。

查询泛型组件时传原函数，例如 `getControllers(Loop)`。写成 `getControllers(Loop<number>)` 会让 TypeScript 按数字条目推断，但运行时仍返回同一份集合，其中可能还有字符串条目的实例。

## 样式配置

| 使用位置 | API | 行为 |
| --- | --- | --- |
| 调用方 | `<Flex $col $gap="1rem">` | 直接表达通常的实例配置 |
| 调用方 | `$styleConfig`（`KitStyleConfigProps<Config>`） | 支持整个配置及字段 Source，字段与直接属性同名。显式对象同名字段优先，即使该值为 `undefined` |
| 组件定义 | `options.$styleConfig` | 根样式解释声明，按最终值调用 `Token.set`，交给真实根应用实例覆盖。清空撤销覆盖，共享默认值保持 |
| 样式模块 | `ButtonStyleTokens.buttonGap` | 从 `@edsolater/uikit` 直接导入 `ButtonStyleTokens`，无需挂载组件或查询实例 |

写组件样式时，值域由组件声明，用公共 `StyleConfig<Config>` 校验解释表。普通字段提供函数，静态布尔快捷可以提供目标映射。内部区域有自己的解释位置。见 [样式配置约定](../guide/组件Props与Controller状态.md#样式配置与原生样式)与 [结构查看](../guide/组件结构查看.md)。

领域入口见 [Kit](../../src/components/tools/kit/index.ts) 和 [字段控制](../../src/components/tools/createPropsController.ts)。

## 公共输入速查

| 用途 | 字段 |
| --- | --- |
| 内容和标注 | `children` 提供内容，`label` 提供名称，`descriptionDisplay` 控制结构说明 |
| 实例 | `name` 补充寻址别名，`id` 支持直达，`ref` 接收 Controller |
| 组合 | `shadowProps` 补充声明，`use` 接入插件，`on` 声明事件 |
| 呈现 | `$styleConfig` 接收组件支持的样式配置，`class` 与 `style` 传给宿主 |
| 宿主 | `if`、`wrapOutside`、`htmlProps`、`domRef`、`as` 见 [Piv](../../src/components/Piv/README.md) |

[各组件](Components.md#组件接口速查)的 Props 表列出字段取值，省略公共 Source 包装。必填标记沿用业务声明。字段是否生效取决于组件如何消费和转交它。样式快捷字段以 `# Kit 使用参考

`kit` 定义一个具有独立界面身份的组件，接入结构标记、输入来源、根样式和实例控制。组件决定呈现什么，Piv 负责创建真实节点并消费节点声明。已有组件的节点能力可通过 [Plugin](Plugin.md) 接入。

UIKit 组件、项目本地组件和业务组合均通过此入口定义。`ComponentIdentityMarker` 仅由 `kit()` 内部使用，组件作者和使用方不得直接导入、调用或手工包裹。需要组件身份时使用 `kit()`，不另建标记包装。App 仍可通过公开的 `ComponentIdentityMarkerStructureViewTrigger` 开关结构查看。

以下入口从包根 `@edsolater/uikit` 导入。组合现有组件时，按 [组件嵌套](../guide/组件嵌套.md) 选择内容和承载关系。

设计组件默认、语义输入和样式入口前，先读 [Kit 公约](../guide/Kit公约.md)：调用方组织信息，组件承担呈现。常用字段的含义与边界见[共同词汇](../guide/Kit公约.md#常用-props-的共同词汇)，本页继续说明定义机制。

## 定义组件

关于框架和组件各自负责哪些声明、类型检查到哪一步，见 [Kit 设计专题](../../src/components/tools/kit/docs/reference--Kit设计.md)。

普通组件和泛型组件都直接导出一次 `kit(options, render)` 的返回值。普通组件写 `kit<Props>`，Controller 从 Props 的 `ref` 取得。泛型组件优先把业务泛型直接写在 render 上。

组件作者只定义输入和自身提供的能力。组件作者在 `KitProps` 的 `props` 中写业务完成值。Kit 只给顶层字段加上 `Source`，按定义保留消费时的必填性。调用签名使用 `Partial<XxxProps>`，所有输入均可省略，已提供的值仍须符合声明。用返回的组件函数身份关联实例集合。禁止手写 `XxxComponent`、用嵌套工厂或类型断言拼装返回值，也不要在组件中声明登记机制或另列集合要排除的字段。需要引用完整组件类型时使用 `typeof 组件名`。

以 [Loop](../../src/components/kits/Loop/Component.tsx) 为例，render 直接接收 `LoopProps<Item>`。调用方从 `each` 推导条目类型，内容工厂和实例 `ref` 共享该类型。选项 `controllerChildren: false` 让 Loop 自行向工厂提供条目和索引。普通组件省略该选项，Kit 便向函数式子内容提供当前实例的 Controller。详见[函数式 children 的调用权](../../src/components/tools/kit/docs/函数式children的调用权.md)。

| 公开入口 | 填写什么 | 得到什么 |
| --- | --- | --- |
| `KitProps<Config>` | 业务组件声明 `props`、`controller`，按需指定 `$styleConfig`、`domTag`。直接输入和 `shadowProps` 都可以声明通用字段，组件按用途决定哪些字段生效 | Piv 公共输入、补充声明、结构查看、样式快捷字段、ref 与通用函数式 children。默认宿主为 div |
| `KitController<Config>` | `props` | 框架提供实例 `props(key)`，业务接口继承后直接声明自己的成员 |

普通内容需要限定值域时，在 `KitProps` 的配置里声明 `children: string` 或 `children?: JSX.Element`。必填性只描述消费要求，外部仍可省略。通用回调由 Kit 提供组件的 Controller。Loop 和 Tabs 在 `props.children` 中声明工厂 并关闭通用回调。

`KitOptions<Props>` 使用组件输入确定互斥分组的候选字段。实际传入 `kit` 的定义对象填写以下字段。

| 定义字段 | 是否必填 | 用途 |
| --- | --- | --- |
| `name` | 必填 | 组件固定身份，交给结构查看和核心上下文 |
| `controllerChildren` | 可选 | 默认由 Kit 将 Controller 传给函数式子内容。业务内容工厂填 `false`，由组件自行调用 |
| `componentDescription` | 可选 | 定义端职责说明。实例业务名称用 `label`，由 Piv 转成原生无障碍名称 |
| `variantGroups` | 可选 | 互斥分组的 `groupName` 和 `candidates`，供受控输入建立缺省分组来源 |
| `$styleConfig` | 可选，须有对应的 Props 配置契约 | 解释当前根实际消费的样式字段，可以只提供根使用的子集 |

实例创建时执行一次 `render(props, context)`。动态值在实际消费位置读取。`props` 已按定义归一，组件 `ref` 由 Kit 交付。上下文类型为 `KitComponentContext<Members>`。

组件按用途选择模板根，用 Piv 声明原生语义节点，也可以组合负责当前用途的承载组件。Kit 负责当前组件的 Controller 和身份。下方 SaveStatus 直接用 Piv 显示一个值。

| 上下文成员 | 使用时机 | 结果 |
| --- | --- | --- |
| `name` | 核心需要引用定义身份时 | 可作为 Piv 根的 class，与结构查看共享同一个名称 |
| `addController(members)` | 组件有自有业务能力时，在读取子内容前调用 | 每次可提交一部分自有业务成员，类型须匹配已声明的成员。后登记覆盖，撤回后恢复 |
| `onCleanup(cleanup)` | 建立归本实例所有的资源时 | 退出时执行清理。从事件回调登记时也归创建该上下文的实例 |

### 示例

保存状态由调用方声明，组件将状态来源交给 Piv 显示。此处用组件 ref 演示一次实例输入干预。

```tsx
import {
  Button,
  Piv,
  createRef,
  kit,
  type KitController,
  type KitProps,
} from '@edsolater/uikit'

type SaveStatusProps = KitProps<{
  controller: SaveStatusController
  props: {
    /** 必填。当前保存进度。 */
    status: '待保存' | '已保存'
  }
}>

type SaveStatusController = KitController<{
  props: SaveStatusProps
}>

const SaveStatus = kit<SaveStatusProps>(
  {
    name: 'SaveStatus',
    componentDescription: '显示保存状态',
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

业务必填表示消费时需要该值。Kit 不检查补充输入是否齐全，也不替缺失值编造默认值。Loop 的 `each`、Database 的 `data`、Select 的 `options` 和 TextArea 的 `value` 在对应消费位置仍有缺失检查。空数组和空字符串是有效输入。 `children` 和 `ref` 由调用方直接提供。

第一次渲染确定字段名和来源位置，之后更新已经声明的字段值。显式 `undefined` 也算声明。核心读取字段后，同层可继续读取，下一层自动接收尚未消费的声明。需要下层继续使用该值时显式交付结果。通常以 `<Piv shadowProps={props}>` 转交公共节点输入，以 `{props.children}` 提供本组件渲染的内容。节点属性的累加与覆盖规则见 [Piv 的补充声明](Piv.md#补充声明与-plugin)。

### 字段读取与写权限

[`controller.props(key)` 的设计范围](../../src/components/tools/kit/docs/Controller的输入边界.md)是当前组件对外声明的输入。Piv 等下游展开、合并或转换后的属性由消费端管理。

每个实例的每个可控字段都有[独立且稳定的 State 对象](../../src/components/tools/kit/docs/本地State的创建时机.md)，也允许[写入创建时省略的可控字段](../../src/components/tools/kit/docs/省略字段的首次写入.md)。多个字段接收同一份可写 State 时，各自的 `set` 会[转接给同一个目标](../../src/components/tools/kit/docs/已有State的写入语义.md)。

Kit 对业务字段和公共字段统一交付 Source。转交时保留来源，取值时由消费者选择 `val` 或 `untrack(() => val(...))`。例如，Dode 创建元素时只取一次标签值，显隐条件则在响应式位置持续读取。可选回调写成 `val(props.onChange)?.(checked)`。

同一实例按键重复查询取得同一个 State。省略且没有缺省来源的字段初次读到 `undefined`，可控字段支持首次写入。业务回调和内容工厂可用 `set(() => nextCallback)` 替换。Kit 自己交付实例的 `ref` 只允许上游提供，写入会抛错。对于 class、style、htmlProps 等累加字段，写入改的是本层直接贡献，字段原有合并规则继续适用。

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

每个 Kit 实例默认拥有 Controller。`props(key)` 按字段取得控制视图。用于 `ref` 和通用函数子内容的批量登记在创建时确定，晚到的 `ref` 不改变登记范围。集合复用 FNKit 的 `VirtualBatchAccessor`，成员类型从组件的 `ref` 取得。

从 `@edsolater/uikit` 导入 `getControllers`。传入同一个组件函数会取得同一份实时集合，组件同名也不会共享集合。用 `getControllers(SaveStatus).length` 查看已登记的实例数，用 `getControllers(SaveStatus).forEach(instance => instance.props('status').set('已保存'))` 批量更新它们。登记本身不保证本层提供了 `status`。泛型组件的集合只提供基础 Controller 类型。需要操作具体字段时，优先通过实例 `ref` 获取精确类型。详见[泛型调用与实例集合](../guide/组件Props与Controller状态.md#泛型调用与实例集合)。

查询泛型组件时传原函数，例如 `getControllers(Loop)`。写成 `getControllers(Loop<number>)` 会让 TypeScript 按数字条目推断，但运行时仍返回同一份集合，其中可能还有字符串条目的实例。

## 样式配置

| 使用位置 | API | 行为 |
| --- | --- | --- |
| 调用方 | `<Flex $col $gap="1rem">` | 直接表达通常的实例配置 |
| 调用方 | `$styleConfig`（`KitStyleConfigProps<Config>`） | 支持整个配置及字段 Source，字段与直接属性同名。显式对象同名字段优先，即使该值为 `undefined` |
| 组件定义 | `options.$styleConfig` | 根样式解释声明，按最终值调用 `Token.set`，交给真实根应用实例覆盖。清空撤销覆盖，共享默认值保持 |
| 样式模块 | `ButtonStyleTokens.buttonGap` | 从 `@edsolater/uikit` 直接导入 `ButtonStyleTokens`，无需挂载组件或查询实例 |

写组件样式时，值域由组件声明，用公共 `StyleConfig<Config>` 校验解释表。普通字段提供函数，静态布尔快捷可以提供目标映射。内部区域有自己的解释位置。见 [样式配置约定](../guide/组件Props与Controller状态.md#样式配置与原生样式)与 [结构查看](../guide/组件结构查看.md)。

领域入口见 [Kit](../../src/components/tools/kit/index.ts) 和 [字段控制](../../src/components/tools/createPropsController.ts)。

 开头，Token 分为包入口可导入的成员和样式内部使用的变量。

## 从组件外执行命令

```ts
import { runCommand } from '@edsolater/uikit'

await runCommand('Card.Button[0].click')
await runCommand('#save.setStatus', ['loading', true])
await runCommand('#save.setStatus', { args: ['loading', false] })
```

应用同时挂载一个 UIKitRoot。每次调用同步取得 FNKit TaskResult，可直接 await 或读取 result。参数列表是配置中 args 的简写。未找到目标、重名未指定下标、终点不可调用和业务异常都由任务拒绝交付。

定义名始终可用，实例 name 补充别名，大小写敏感。地址名称只含英文字母、数字、下划线、中划线和美元符。每段先查当前控制器，再逐层找最近的匹配组件。相同层次按当前顺序从 0 编号。使用 # 加组件直接声明的 id 可跳过祖先，数组中的每个 ID 都能寻址，跨实例重复时会报错。省略中间层时，新增更近的同名实例会改变目标，需要稳定指向时使用唯一 ID。

`Input.focus` 只调用 Input 的公开操作。组件可借助自身插件完成聚焦。若组件没有公开 focus，即使有可聚焦的宿主也会寻址失败。例示 `Menu.select` 接收当前层的项目标识，`NumberInput.stepUp` 沿用原有步长和范围，`Checkbox.toggle` 将新勾选状态交给 onChange。

命令从组件树读取当前实例的 Controller，无需传 ref。通用方法 `await runCommand('Button.props', ['loading'])` 返回字段 State。根实例直接用 `runCommand('props', ['name'])`。路径只在末端调用方法。

回调会改变当前实例能执行的命令。比如传入 `Checkbox.onChange` 后，`Checkbox.change` 直接调用回调，参数由调用者提供。要让组件根据禁用状态和当前值决定是否切换，用 `Checkbox.toggle`。外部 `on` 事件也可提供同名入口。组件或插件通过 `addController` 后登记的同名操作优先。插件返回的控制器只在明确登记后才向组件提供相应方法。
