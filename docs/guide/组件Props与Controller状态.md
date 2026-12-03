# 组件 Props 与 Controller 状态

Props 是组件的声明入口，负责初始界面与持续变化的来源。Controller 提供实例的业务操作，`.props(key)` 按字段名提供 State 视图；初始化仍通过 Props 表达。**实例创建时确定各来源提供的字段名，运行期间只更新这些字段的值。** 这同样适用于 `shadowProps` 和 Plugin 提供的字段。见[实例创建时固定字段](#实例创建时固定字段)。

包根导入、定义选项和调用示例见 [Kit 使用参考](../reference/Kit.md)。

## 按目的聚合组件定义

所有公开 Kit 组件先声明 Props、字段协议与 Controller，再让实现满足声明。公开类型不从组件实现反推。

| 负责位置                  | 聚合内容                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `Component.prop.ts`       | 主体命名的 Props、PropsDefinition 类型与值、Controller 声明，以及候选事实和紧邻的派生类型 |
| `Component.style.ts`      | 本组件的 StyleConfig 类型、箭头解释函数、Token 与样式规则                                 |
| `Component.tsx`           | 组件装配、内容渲染，以及实际业务 Controller 的创建与交付                                  |
| `components/tools/kit.ts` | 公共输入、字段协议、组件创建与实例装配；KitOptions 紧邻 kit，不按类型与实现拆开           |

`KitProps<{ $styleConfig: Config; controller: Controller; domTag: Tag }>` 聚合 Piv 节点声明、组件用途说明、样式输入与组件 ref；domTag 缺省为 div。`children` 保留为统一公共输入及控制字段；当前组件使用业务值产生内容，不意味着公共协议需要删除这个入口，也不要求组件额外创建另一套内容回落。Article、Heading 与 Text 的固定根语义仍由各自声明表达。确有字段形状差异时，先核对共同模型，再处理必要的语义覆盖，避免按每个当前消费者分割公共协议。

Kit 的信息整合类型统一接收具名配置对象。`KitProps` 的 $styleConfig、controller、domTag 及整个配置对象均可省略；缺省分别为无具体字段的样式配置、通用输入控制形状和 div。组件需要精确 ref 时仍显式填写自己的 controller。其他聚合类型沿各自契约声明 props、propDefinition、controller 或 styleTokens，详见[信息整合类泛型的设计准则](信息整合类泛型的设计准则.md)。

所有 Kit 组件统一使用 `$styleConfig` 选择样式契约，公共字段表提供同一个读取入口。

`KitPropDefinition<OwnDefinition>` 只接收自有字段模式，并在内部覆盖同名公共模式。公开 `kitPropDefinition` 完整组合各字段拥有者的定义；私有 `kitCommonPropDefinition` 只拥有 ref 与 $styleConfig。组件无自有字段时，Props 和自有模式仍保留明确的空槽。

以 Flow 的现役声明为例，以下内容分别归对应文件：

```tsx
// Flow.prop.ts
export const componentName = 'Flow'

export type FlowProps = KitProps<{
  $styleConfig: FlowStyleConfig
  controller: FlowController
}> & {
  // 自有输入
}
export type FlowPropDefinition = KitPropDefinition<{}>
export const flowPropDefinition: FlowPropDefinition = {
  ...kitPropDefinition,
}
export interface FlowController extends KitController<{
  props: FlowProps
  propDefinition: FlowPropDefinition
}> {}

// Flow.tsx
export const Flow: KitComponent<{
  props: FlowProps
  controller: FlowController
}> = kit(
  {
    name: componentName,
    componentDescription: '组织内容方向',
    propDefinition: flowPropDefinition,
    $styleConfig: flowStyleConfig,
  },
  (props, { name }) => (
    <Piv shadowProps={props} class={name}>
      {props.children}
    </Piv>
  ),
)
```

`KitComponent<{ props: Props; controller: Controller }>` 为核心参数提供上下文，核心不再标注 props 或 Context 的类型。kit 检查完整字段表、读取后的输入、生成的 Controller 与 ref 接收协议；处理函数不参与公开契约的推导。无具体配置字段的组件使用 `KitProps<{ controller: Controller }>`，仍保留对象配置及其 Source 输入，允许 `{}` 和 `undefined` 清空，不接受原始字符串等值。根解释集合可以省略，也可以显式声明 `{}`。

每个组件的 `componentName` 统一定义在自身 `.prop.ts` 的元数据位置，组件实现与自有根样式引用同一身份。它不从包根汇总为同名出口，子部件和 Token 的独立名称保持各自含义。

## 实例创建时固定字段

同一个组件可以有不同的实例，每个实例在创建时按调用处的直接 Props、`shadowProps` 和 `is` 中各 Plugin 的声明确定输入。首次渲染初始化收齐这些声明和组件生成的缺省字段后，字段名在该实例存活期间保持固定。类型定义列出可选字段，实例只拥有实际声明的字段。

```tsx
const label = createState<string | undefined>(undefined)
const view = <Piv shadowProps={{ label }}>归档</Piv>
label.set('归档订单')
label.set(undefined)
```

这个 Piv 从创建起就有 `label` 声明。设置文字会更新原生名称，清空文字后 `label` 仍在；另一处直接写 `<Piv>归档</Piv>` 的实例则没有这项声明。若能力需要按条件启停，在创建时声明字段，再用该字段支持的布尔值或空值表达条件。Controller 同样只干预已纳入实例的字段值。

字段携带的数据仍由业务决定。例如 Table 的 `data` 可以换成一批新记录，既有 `children` 可以换成新的 JSX。这个约束也不规定 `htmlProps`、`style` 等值内部的字段合并规则。

在已取得的 Controller 上调用 `controller.props('invalid')` 总会得到 State。同一实例重复查询同一字段沿用同一节点。显式传入 `invalid={undefined}` 占有字段，定义允许写入时可直接调用 `controller.props('invalid').set(true)`。省略且没有缺省来源时，查询返回共享的 `undefinedState`，读取为 undefined，写入立即抛错，实例字段集合保持原样。

## 公共声明与逐层消费

- Kit 统一处理 `shadowProps` 和 `is`，组件核心直接使用处理后的 Props。业务组件通过公共调用契约获得这两个入口，不在自身 Props 重复声明，也不从 context 取解析工具。
- `shadowProps` 补充当前组件字段；`is` 接入已构建 Plugin 的声明，不重跑 core。公共工具位于 `src/components/tools/propsDeclaration`，Piv 也使用它们，节点字段语义仍由 Piv/Dode 负责。
- 当前层读取字段即认领。自动下传只交接尚未消费的声明；需要下层继续使用已消费值时，当前组件显式提供该值或转换结果。同层重复读取保留动态来源，独立实例不共享消费状态。
- Plugin 条目的认领与注入字段的消费分开：上层已经接入的条目不在下层再次展开，其尚未消费的字段仍可继续交接。
- 显式 `undefined` 是已声明的值，高优先级声明覆盖低优先级；具体配置同名字段优于快捷方式，包括 `undefined`。
- 原始数据可以共享。下层遵守正常消费和交接协议，不直接枚举、展开原对象来恢复已消费声明；框架内部探测和接线不算业务消费。
- 普通组件与泛型入口统一使用 `KitInputProps` 扩充调用契约：没有补充来源时保留原必填字段；显式提供非空类型的 shadowProps 或 is 容器时，可由该来源提供业务字段。children、ref 维持原直接调用契约，补充字段的值域与泛型关联不放宽；来源是否实际提供所需字段由调用方负责。

```mermaid
flowchart LR
    Direct[直接 Props] -->|创建时提供字段| Kit[实例的声明字段]
    Shadow[shadowProps] -->|创建时提供字段| Kit
    Plugin[Plugin 通过 is 接入] -->|创建时提供字段| Kit
    Values[字段的当前值] -->|随来源更新| Core
    Kit --> Core[组件核心读取并认领]
    Core --> Remaining[尚未消费的声明]
    Core --> Explicit[显式重新提供的值或效果]
    Remaining --> Next[下层 Kit 或 Piv]
    Explicit --> Next
```

## 创建时决定是否启用输入控制

创建时提供有效组件 ref，或直接传入函数式 children，都会在上游 Props 和核心之间启用输入控制。函数式 children 在子内容被消费时接收当前 Controller，并与 ref 共享同一个实例。JSX 中可直接写箭头函数或传入回调变量。Field、Loop 自有的函数子内容沿用各自的参数。

两种启用条件都没有时，核心直接消费输入。domRef 只交付原生节点。

```mermaid
flowchart LR
  subgraph Application[使用方]
    P[声明式 Props]
    R[组件 ref 接收器]
  end
  subgraph Component[组件实例]
    H[输入控制]
    K[组件核心]
    C[最终 Controller]
    D[真实根与子内容]
    F[完整字段协议]
    F --> H
    H --> K
    K --> D
    H -->|可写输入 props| C
    K -->|已声明业务能力| C
  end
  P -->|初始 ref 或函数式子内容启用| H
  P -->|未启用| K
  C --> R
  C -->|注入函数式子内容| D
  R -->|后续输入干预| H
```

kit 负责同一个 Controller 的组装、登记、ref 换接和透明 ComponentIdentityMarker；Piv/Dode 负责真实节点及原生声明的消费。样式和组件用途说明通过根声明上下文传递，在真实根处消费后停止向子内容传递，不增加容器 DOM。

受控模式在实例存活期间保持不变。更换已声明 ref 的接收器会交付同一个 Controller，清空该值不注销实例，卸载才退出 `.controllers` 集合。组件 ref 与原生 domRef 各自独立。

## 字段协议决定读取与控制入口

Controller 用 `props(key)` 查询字段，组件定义决定已声明字段的写权限。原生字段由 Dode 声明，来源与节点能力由 Piv 组合，用途说明由 ComponentIdentityMarker 提供，组件只补充自有字段及确有不同语义的覆盖。

| 字段定义            | 核心取得的内容                                       | 已声明字段的 Controller 视图 |
| ------------------- | ---------------------------------------------------- | ---------------- |
| `source`            | 来源 State，交给实际消费者读取                   | 可写 State       |
| `tracked-value`     | 当前值，本次读取参与响应依赖收集                     | 可写 State       |
| `untracked-value`   | 当前值，不收集本次外层响应依赖；再次读取仍取得当时值 | 可写 State       |
| `only-through-prop` | 上游原声明，不解包、不缓存                           | 只读 State，写入抛错 |

`source` 字段无论是否启用 Controller，都由声明拥有层交付稳定 State，普通字段跟随当前选中的声明，累加字段保留原合并规则。取得节点不求值。已声明字段的来源更新后，消费者继续读取同一节点。

公共 `children` 默认采用 `tracked-value`；未启用输入控制时，JSX 在实际渲染位置读取，使子组件创建时取得该位置的 Provider 上下文。启用 Controller 后仍可通过 `controller.props('children').set(...)` 替换内容。处理文本数据的组件可自行声明 `source`；Loop 与 Field 的内容工厂继续只由 Props 提供。

字段状态、只读来源视图与默认来源工厂归输入控制创建时的实例作用域，按实际读取需要建立并缓存。只取得节点累加字段的核心来源视图时，不预建其直接贡献的可写 State；Controller 仍按需取得可写 State。缺省工厂在第一次实际需要缺省来源时构建一次，其交付的 Source 持续读取。查询只交付节点。首次指令写入尚未消费的可写字段时，State 接通该字段的来源，后续上游变化仍能传入。尚未完成的来源可以被本地值覆盖，透传或缺席字段的写入会在求值前抛错。

显式 undefined 仍是已声明输入，不调用默认工厂。Controller 对已声明字段的写入只改变本层的值，上游对象和本层字段集合保持原样。普通字段的 State 同时供核心与 Controller 使用，不用 Effect 复制一份值。

class 的每一层独立贡献类名，本层没有类名时仍使用补充层的类名。其他累加字段跨层转交时，保留字段的读取方式和显式 undefined 截断低优先级声明的结果。即使受控字段以稳定 Source 提供，下层也沿用原声明的截断结果。Source 当前读到 undefined 时，低优先级声明仍可参与合并。

class、style、id、htmlProps、on、domRef、label 等节点累加字段按来源层处理：Controller 只干预本层直接声明，核心与 Marker 取得该直接贡献和补充来源经原规则合并的结果。未干预时保留原始 Source 形态；对 class 以外的这些字段，直接 undefined 和 Controller 显式清空会截断补充来源，直接交给组件的 Source 当前为空时，仍保留它的声明身份。Controller 写入后，字段合并读取该层当前值来判定截断。各层读到的顶层 undefined 不贡献值。默认来源和本层干预不是本层外部输入声明；它们被上层显式交付后，会成为下一层的输入。

Kit 的输入入口是 `prepareComponentProps(rawProps, options)`：返回的 `props` 交给组件核心，`getPropState` 供受控实例按键查询 State，`markerProps` 的惰性字段供 Marker 读取结构信息。补充输入展开、样式归一、Variant 缺省分组与候选省略、按读记录字段使用权，统一由该入口负责。核心渲染不再拼装声明解析器和控制视图。

`markerProps` 只提供 Marker 所需的 `label` 和 `descriptionDisplay`，通过 getter 借读当前显示内容；不会建立当前字段的新认领或预热核心的稳定 Source。已有认领沿原读取者身份继续解释来源。内部 `createPropsController` 返回核心读取视图 `props`、供 Controller 使用的 `getPropState(key)`，以及供 Marker 借读的 `readProp`。公开访问器类型为 `ControllerProps<Props>`。数据阶段分别用 `rawProps`（调用者提供）、`normalizedProps`（合并且完成样式归一）、`directProps`（只保留本层直接贡献）表达。底层声明工具的 `resolvedProps` 表达合并结果，`markUsedOnRead()` 为读取结果记录本次传递中的字段使用权，不修改原对象；同层可以重读，下层不能自动再取得已使用字段，显式重给则是新声明。

组件核心只执行一次，输入干预不重放创建动作。原生 `as` 与 Text 的 block/p/emphasis、Heading 的 level 在创建时选择根标签；Piv 的 if 在字段存在时启用显隐，首次显示创建一次，之后保留同一元素。Loop.children 与 Field.children 是构建工厂，只有调用处能提供和替换。Controller 可以取得只读视图，读取交付工厂本身。Loop.each 保留列表来源，由精确实例 ref 控制；Table.keys 按当前值决定显式列或默认字段列。

字段身份沿用 Piv 的 ID 值域与 `String` 规范。`createFormFieldId` 在 FormField 领域生成持续读取的身份 Source，消费后的 Props 直接交接其余声明；实际控件显式取得这份 ID，不再创建过滤转发视图。显式身份包括 undefined 时优先于字段上下文，ID 只路由给实际控件一次。FormField 和自带 Label 的 Checkbox 在需要关联时生成缺省身份；独立原生控件没有身份输入时保持无 ID。FormField 上下文传递身份 Source，标题与控件共同跟随更新。

## 业务能力与输入控制组合

组件先声明最终 Controller 的业务成员，再在核心内通过 `exposeController` 提供实际对象。kit 在 render 返回后补上 `.props` 并交给 ref。没有业务成员时无需交付空对象，框架不推断或补造业务能力。

Button 的状态能力、Input 的有效性能力继续由各自解析器拥有。`.props` 干预输入，顶层能力表达组件自己的状态和操作，两者按既有来源关系连接，不按同名自动关联。Input 的 invalid 输入与 validIf 仍经过有效性规则产生最终状态。

Variant 与 Status 解析器用 `effectResult` 返回生成的属性列表，调用方可解构为 `variantEffectResultProps` / `statusEffectResultProps`，再交给 Piv 的 `shadowProps` 输入。产物名称与输入协议分开。解析副作用为 `effect(parsed) => ShadowProps | void`：Variant 每组传入该组稳定的选中 Source，Status 传入完整状态 Sources；每次解析只执行一次对应 effect，返回一份附加声明或不返回。各组产物保持组顺序，自动生成的 data-* 声明最后加入。

Button、Board、Card 的互斥分类由同一份 `as const` 候选事实定义。kit 依据 `variantGroups` 准备缺省分组来源与候选省略；组件只解析一次当前分类和节点效果，不再注入输入控制准备函数。显式分组包括 undefined 时接管候选，原冲突诊断保留。

组件资源通过 Context.onCleanup 绑定当前实例，即使解构后在事件中调用也保留原 owner。Context.name 与 Marker 使用同一身份，不依赖祖先 KitContext 或 App 根。

## 样式配置与原生样式

默认呈现和信息用途先按 [Kit 公约](Kit公约.md) 判断，本节说明样式输入与覆盖机制。`$` 标识样式配置，例如布局方向、间距和宽度；判断看属性表达的职责，不能只看它最终是否影响外观，也不要求它与某个 CSS 属性一一对应。

推荐名称及职责见 [Kit 公约](Kit公约.md#常用-props-的共同词汇)：`tone` 表达信息，`variant` 表达构成形态，`$size`、`$emphasis` 表达高层呈现选择。公约不代表现役 API 已迁移；Button 当前仍使用 `appearance`、`size`、`emphasis` 等字段，以及 `danger`、`strong`、`outlined`、`large` 等确定描述词简写。实际调用以 [ButtonProps 定义](../../src/components/kits/Button/Button.prop.ts) 为准，不为旧入口额外添加一组别名。

```tsx
<Button danger strong outlined>删除</Button>
<Flow $col>内容</Flow>
```

shortcut 表示更直接的写法，不决定是否加 `$`：组件语义的简写仍属于组件语义，样式配置的简写仍属于样式配置。

编写组件调用时，先使用默认和正确的语义组件，确有排列差异再选公开配置。已有 shortcut 能表达意图时用最短写法，例如纵排直接写 `$col`。Flow 的 `compact` 表达必要的紧密排列，`auto` 或清空恢复默认。直接要求较小文字的 `$small` 属于高级外观逃生入口，具体 CSS gap 字符串又是更底层的逃生入口，通常都不需要使用。`$styleConfig` 负责整组动态配置或统一覆盖，不替调用方决定哪些样式本来该由组件承担。

```tsx
<Flow $col>纵排内容</Flow>
<Flow $col $gap="compact">确需紧密排列的相关内容</Flow>
<Grid $columns={3} $responsive={false}>内容</Grid>
```

StyleConfig 类型由组件样式文件独立声明，平铺定义以 `satisfies StyleConfig<Config>` 校验：实际字段使用函数效果，布尔快捷可使用对象映射。kit 从 Props 的显式配置契约取得值域，支持整体和字段 Source；处理函数的参数不反过来定义应用 API。

同一配置可以由多个真实消费作用域解释。kit 定义中的 `$styleConfig` 是根作用域使用的字段子集；单元格等内部作用域各自用完整的 `StyleConfig<ScopeConfig>` 声明自己的字段解释。公共配置形状保持一处，不要求根元素接管内部节点的全部配置。

解释函数通过 `Token.set` 提交当前实例的 CSS 标量覆盖。Piv 应用和清理覆盖，共享 Token 默认值不变；省略字段沿用默认效果，清空配置撤销此前覆盖。`$styleConfig` 对象字段与直接属性同名，保留 `$` 前缀。Grid 的配置模板与响应布局分别由 Token 表达，动态模板更新不会压过窄屏退列。

Table 的紧凑模式和列宽配置共同位于 `TableStyleConfig`。根作用域解释紧凑模式，表头和单元格按当前列读取同一配置中的宽度、最小宽度，在自身样式作用域中解释，不把每列 CSS 的单位转换放进组件装配。

Flow 默认横排，通常不必写 `$row`；需要明确覆盖方向时再使用。`$row`、`$col` 是布尔快捷，false 或 undefined 不启用快捷。推荐顺序与冲突优先级是两件事：日常调用优先写 shortcut；多个写法同时存在时，显式 `$styleConfig` 来源高于直接 `$direction`，直接 `$direction` 高于直接快捷。同来源内主字段优先，同来源多个快捷按输入出现顺序后者胜出。下面仅说明冲突结果：

```tsx
<Flow $col $direction="row">横排内容</Flow>
<Flow $direction="row" $styleConfig={{ $col: true }}>纵排内容</Flow>
```

快捷直接写在同一份定义中：`$row: { $direction: 'row' }`、`$col: { $direction: 'column' }`，`$direction` 仍是原来的函数效果。对象只能指向字符串值字段，值沿目标字段的原契约校验；不能形成快捷链或从枚举自动生成。

独立 Utils 直接解释该定义与当前配置，先为每个目标选唯一有效值，再按定义中的函数顺序应用一次。组件不用调用工厂、展开另一张解释表或重复判断优先级，普通函数仍只接收本次选中的值。

聚合结果保留非枚举的来源和输入顺序信息，字段和值保持原样。工具从当前有效值中选出唯一胜者，只应用一次效果；显式主字段 undefined 清空该组且不调用效果，直接主字段 undefined 可回落快捷。Controller 替换为普通配置对象时按该对象自身的一层输入解释，不回读原 props。

原生 `style` 由 Piv 继承，是不推荐使用的底层逃生舱；Kit 不重复定义另一套 CSS style 类型。常规使用依靠组件默认样式与语义配置，实际节点声明沿 `shadowProps` 到达同一真实根。

## 泛型调用与实例集合

Board、Card、Loop、Table 的公开泛型协议在各自 .prop.ts 中先行声明，具体 ref 保留 Tag、条目或 Row/ColumnKey 的精确关联。运行装配只连接一次 TypeScript 包装后的调用形状，不增加运行转发层。

`.controllers` 可同时包含不同类型的实例，只提供安全共同字段。Board、Card、Loop、Table 和 Database 的异构集合都不提供 ref 查询，只有精确实例的 `props('ref')` 可以取得该接收器的只读视图。以下字段也留给精确实例：

| 组件集合     | 由精确实例 ref 操作的字段                         |
| ------------ | ------------------------------------------------- |
| Board / Card | as、htmlProps、on、domRef、shadowProps、is        |
| Loop         | each、children（内容工厂只读）                    |
| Table        | data、keys、renderParts、cellTitle、cellIntensity |

这是公开集合类型的边界，不增加运行过滤或第二份状态。Card 复用 Board 的承载字段与渲染行为，但两者各有 Marker 和实例集合。Article 固定 article 根，正文与 Card 容器分别拥有自己的实例；组合方向由信息含义决定，见[组件嵌套](组件嵌套.md)。

Popover 等 Plugin 通过能力结果的 controller 使用，不接入组件 `.props`。实际 Button、Card 或其他节点仍拥有组件身份与样式，Plugin 只负责其功能与 DOM 绑定生命周期。

## 正常使用与特殊干预

日常界面与初始状态用 Props 声明。回调或生命周期中的特殊需要可通过实例 Controller 操作，已声明 loading 的实例可执行 `button.props('loading').set(true)`。当每个目标都声明了 loading，可执行 `Button.controllers.forEach(button => button.props('loading').set(true))`；遇到缺席字段会抛错。调用方负责通过业务关系选择本次要修改的实例。使用 `createRef` 时，实例交付前仍需等待 ref 或使用其可选方法。

函数输入按字段协议读取，不因读取而调用。通过 State 替换函数时，使用 `field.set(() => nextCallback)` 保留原可写计算协议。ref 使用 only-through-prop，`val(controller.props('ref'))` 读到原接收器，只有上游能替换它。

公开组件只保留这一套声明方式，不提供 PropsOf、ControllerOf、自动输入补全、旧 Inputs 或 directorOptions 适配。节点字段见 [Piv 与通用 Props](../reference/Piv.md)，实现见 [kit](../../src/components/tools/kit.ts) 和 [输入控制](../../src/components/tools/propDefinition.ts)。
