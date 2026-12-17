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
| `KitRenderProps`、`ControlledProps`、`KitPropDefinition` | 移除 KitPropDefinition。KitRenderProps 复用 ControlledProps 表达公共字段的实际读取结果并排除 ref | 内部确实依赖 State 能力的代码仍能安全消费，保留惰性和订阅行为 |
| `KitInputProps`、`KitProvidedInput`、样式相关类型 | 单独验证调用和渲染的差异，只保留确有作用的部分 | 补充来源、样式快捷字段和 Token 查询仍可用 |

业务字段表退出后，Kit 不再检查表中的额外键和读取模式。普通组件从 ref 取得 Controller，检查接收器能否接收实际的字段访问器。组件通过 exposeController 交付业务成员。检查方法参数、回调负载和记录类型的正反例见 [Kit 类型测试](../kit.test.ts)。

## 当前实现

普通组件从 ref 取得 Controller，核心按业务字段推导 State 类型，保留精确的实例集合和样式 Token。Loop、Tabs、Board、Value 和 Database 在 render 上直接声明泛型，旧 Input 映射已移除。Kit 保留 `KitInputProps` 支持补充输入，泛型组件按定义查询只提供基础 Controller。

新入口通过组件函数身份查询集合。遵守项目中所有组件均由 `kit()` 构造的约定，类型签名不再要求登记标记。普通函数不会凭空拥有集合，不能把未经过 Kit 构造的函数交给 `getControllers`。

Database 通过 `state(props.data)` 保留单行与长度的独立订阅。若先对整个数组取值再访问索引或长度，滚动中的行刷新会提前触发。Value 的子值既参与转换回调推断，又允许由 Controller 回调提供，由 [Value](../../../kits/Value/Value.tsx) 在 render 上声明泛型。默认值域写作 `{} | null | undefined`，保留所有值并让 TypeScript 能给函数式子内容提供 Controller 上下文。子值由函数返回且转换规则依赖记录形状时，显式传入记录类型，见 [Value 测试](../../../kits/Value/Value.test.tsx)。

## 迁移前的类型实验说明了什么

隔离实验采用真实业务 Props，调整了 Kit 类型入口和登记类型，未更改项目实现。

1. 单参数 render 原样返回函数类型的实验只验证了 Loop 的直接输入、条目、索引和 ref 推断。另一组实验由 render 推导 P，返回接受 P 的组件时，只通过 `shadowProps` 提供 `each` 会失败。改用现有 `KitInputProps<P>` 描述调用入口后通过。尚不能认定整个 Kit 都可以返回原函数类型。
2. `LoopProps<Item> & KitInputProps<LoopProps<unknown>>` 会要求同一个回调同时接受 Item 和 unknown。合法的显式条目回调被拒绝，部分错误访问却漏过。公共能力不能把已经明确的业务字段再覆盖一遍。
3. Loop、Tabs、Database 的样例能省掉专用 Input。Loop 内部列表须保留 Item。Database 须把 Row、Key 传到列回调。最小改动样例在动态索引和表格返回键处增加了两处局部断言。另一版增加了自有键判断和选列查找，可能改变行为。两版均未证明运行等价。Board 只在放宽部分 options 约束后通过，Value 的转换回调仍与底层 unknown 参数冲突。
4. 纯函数返回类型再交叉登记标记时，样例失去高阶泛型传播。登记生命周期和样式 Token 访问仍有用途。应验证它们能否独立于业务调用签名，不能把标记转移到每个组件的 Props 就算完成。

这些实验只说明类型关系。[重构计划](../../../../../docs/plans/261217_Kit保留业务推断并简化组件声明.md)另行验收真实回调与实例行为。[统一 Source 的浏览器对照](../../../../../docs/todo/261217_Kit所有Props统一作为Source.md)记录了直接替换读取模式时的差异。
