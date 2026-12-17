# 简化 Kit 的派生泛型

**让渲染函数保留业务泛型，Kit 只表达公共能力需要的类型差异。** 组件作者应当能从 `LoopProps<Item>` 直接看出 `each`、内容工厂和 `ref` 的关系。把同一关系再写成 `LoopInput`，会让维护者为理解一份业务声明去学习第二套表达方式。

## 哪些信息只需写一次

- 组件作者用具名 Props、Controller 表达业务字段、方法和实例关系。两者可以互相引用。构造时在 render 上写 `<Item,>(props: LoopProps<Item>)`。需要自己调用内容工厂的组件选择[关闭通用回调](函数式children的调用权.md)。
- Kit 负责把调用者的输入交给组件，保留必要的公共类型检查。即使内部某个步骤需要推导 Props，也无需组件作者再传一次。禁止要求每个组件手写完整调用签名、双重断言或再包一层工厂。
- 调用方直接传数据。条目、列回调、实例 ref 和通用函数式 children 应自动取得对应类型。按定义查询实例集合时允许先确认实例再局部断言，不为此另列业务字段。

## 按实际职责决定去留

| 涉及的类型 | 处理方式 | 必须保住的结果 |
| --- | --- | --- |
| `KitControllerConfig`、`controllerMembers` 和 `propDefinition` | `KitController<{ props: XxxProps }>` 从 Props 确定字段和值。业务方法直接写在继承它的接口上 | 方法参数、ref 负载和字段值仍有约束，非法写入在执行时抛错 |
| `LoopInput`、`DatabaseInput` 等与 `KitGenericProps`、`KitKeyedProps`、`KitGenericPropsAt`、`KitGenericBaseProps` | 已移除映射，由 render 上的业务泛型传递关联 | 同一组件两次调用可以推导不同条目。Database 的记录、列键和回调仍有关联 |
| `KitDefaultItem`、`KitGenericHostInput` | 默认值、约束和宿主关系由拥有它们的组件表达 | Board 的宿主能力不因简化丢失，Kit 无需用值域猜业务关系 |
| `KitFunctionChildrenInput`、`KitGenericComponent` 中依赖 Definition 的分支 | 去掉对读取模式的依赖。业务路径复用原签名，默认路径仅补必要的 Controller 回调 | 不能把两种回调合成任意可选的联合，不能把必填 children 变成可选 |
| `KitRenderProps` | 普通组件沿用业务字段的声明类型，排除已由框架消费的 ref、shadowProps 和 use，并沿用实例的样式与子内容处理 | 业务字段按 Source 消费，字段代理保留惰性和订阅行为 |
| 调用签名 | 直接使用业务 Props，公共能力由 KitProps 组成 | 补充来源和样式快捷字段仍可用 |

组件作者按约定让自己的 Controller 继承 `KitController<{ props: XxxProps }>`，并在 KitProps 中声明对应的 Controller。Kit 信任这份声明，构造组件时不再反推字段访问器并重复校验。组件通过 exposeController 交付业务成员。调用方的 ref 和通用函数式 children 从同一份声明推断实例类型，见 [Field 和 Board 的类型测试](../../test/组件调用与集合的类型约束.test.tsx)。

## 当前实现

普通组件从 ref 取得 Controller，实例查询与集合查询共用该类型。样式 Token 由组件直接导出。Loop、Tabs、Board、Value 和 Database 在 render 上直接声明泛型，旧 Input 映射已移除。泛型组件按定义查询只提供基础 Controller。[查询类型](../controller.ts) 用 FNKit 的 TypeEquals 比较原签名与展开参数后重建的签名。两者不一致时，不能把丢失实参的 LoopProps<unknown> 当成所有实例都能接受的输入。

组件声明 `checked: Source<boolean>`，render 就按这个类型消费。运行时交付的 State Proxy 满足 Source 契约。组件可以继续转交来源，或在消费点通过 `val` 取值。需要指令式写入时，`controller.props('checked')` 仍提供 State。

直接使用底层 `createPropsController` 时，消费视图和缺省工厂也沿用传入的 Props。若只传入 `{ count: 1 }`，TypeScript 会推断为数字，无法反映 source 模式下实际交付的代理。动态字段应按 `Source<number>` 声明，并用 `val` 读取。底层测试通过 `getPropStateProxy` 取得节点并核对它与消费视图中的普通来源字段是否为同一对象。

新入口通过组件函数身份查询集合。遵守项目中所有组件均由 `kit()` 构造的约定，类型签名不再要求登记标记。普通函数不会凭空拥有集合，不能把未经过 Kit 构造的函数交给 `getControllers`。

Database 通过 `state(props.data)` 保留单行与长度的独立订阅。若先对整个数组取值再访问索引或长度，滚动中的行刷新会提前触发。Value 的子值既参与转换回调推断，又允许由 Controller 回调提供，由 [Value](../../../kits/Value/Value.tsx) 在 render 上声明泛型。默认值域写作 `{} | null | undefined`，保留所有值并让 TypeScript 能给函数式子内容提供 Controller 上下文。子值由函数返回且转换规则依赖记录形状时，显式传入记录类型，见 [Value 测试](../../../kits/Value/Value.test.tsx)。

## 直接使用业务 Props

组件的公开调用签名直接使用自己的 `XxxProps`。`KitProps` 通过 `props: XxxProps` 取得补充声明的字段，通过 `controller` 提供 ref 和通用函数式 children，通过 `$styleConfig` 提供样式快捷字段。

例如 [LoopProps](../../../kits/Loop/Loop.prop.ts) 将自身交给 KitProps。Kit 在读取 shadowProps 的类型时才展开字段，避免在定义阶段递归展开整个组件。生成的调用签名为 `<Item>(props: LoopProps<Item>) => JSX.Element`。直接输入和补充输入都能推断条目类型，内容工厂与 ref 共享同一个 Item。

声明为必填的字段必须直接提供。允许只从 `shadowProps` 或插件取得的业务字段在 Props 中声明为可选。Kit 不推测补充来源是否齐全。Loop 的 `each`、Database 的 `data`、Select 的 `options`、TextArea 的 `value` 在消费时仍然缺失就抛错。空数组和空字符串是有效输入。 可选字段在 Controller 读取结果中也包含 `undefined`。

组件调用与实例字段仍有区别。样式快捷字段在入口归入 `$styleConfig`，普通函数式 children 在 Kit 绑定 Controller 后交付。Loop、Tabs 自行调用工厂，显式接受函数来源。
