# Style System 架构

本文件说明样式声明、内容编译和实例覆盖怎样交接。对象定义、使用接口和可观察行为见 [Token 设计](docs/Token设计.md) · [API 参考](docs/样式系统API参考.md) · [行为索引](docs/behaviors/__spec.md)。

## 全局字体族

[字体族由全局唯一定义](../../docs/style/CSS架构.md#字体族由全局唯一定义)。Reset 与 UIKitRoot 同属全局层，UIKitRoot 提供正文环境，Reset 可以为 `code`、`pre` 等原生标签定义代码环境。组件通过语义标签激活环境并继承其字体族，独立绘制时读取宿主计算值。只有用户明确指定的场景可以例外。

## 从定义到浏览器

```text
Condition + Declaration(声明目标, JSSValuable) → Rules → CSSRoot
Rules → rules-to-style-nodes.ts → JSSStyleNode[]
JSSStyleNode[] → compiler/style-nodes-to-content-nodes/compilation.ts → JSSContentNode[]
JSSContentNode[] → content-nodes-to-css-string.ts → CSS string → 浏览器
```

Pieces 提供组件共享的值、规则和效果。规则声明以 `JSSValuable` 接收字符串、数字、`JSSValue` 对象、延迟生产器或 `undefined`。计算工具接收同样的输入，返回记录依赖和输出方法的 `JSSValue`，可继续作为输入。`JSSValue` 也包括只参与资源激活等生命周期的对象。Atom 和 Token 都是 `JSSValue`。Atom 直接接收状态表，在使用位置展开整个声明。Token 在配置的 `state` 中接收状态表。Token 是具备独立 CSS 变量身份的 `JSSValue`，消费位置读取 `var()`，其基础内容在定义位置展开。

[样式入口](index.ts)公开[基础 Mixin 与具体效果](../../docs/style/Mixin设计.md#mixin-能力索引)。Mixin 按印象分类，可以使用相同的 CSS 属性，也可以相互复用。例如 `clickable` 调用 `boundary` 生成焦点轮廓。组件在同一次 `rules()` 调用中组合这些声明与原生属性。

组合时保留必要的顺序与作用范围。例如 `size` 先写逻辑尺寸，再写物理宽高，竖排时允许 `minWidth` 接管同轴的 `minBlockSize`。`paint.bg` 只设置背景色，保留 `material` 生成的图层。`elevation` 决定合成后的整体不透明度与阴影。

[space](pieces/mixins/base/space.ts) 将 `margin` 换算成 `margin-block`。块向外距用外层 Atom 限定流内位置。内层 Atom 的回调先读取原值，`mapAtom` 将换算留在当前用法上，原值和换算后的值共享状态选择。显式的 `marginInline` 和内距在定位后继续生效。padding 的数字按 baseSpace 换算，长度直接使用。density 提供随字号变化的两轴内距。[material](pieces/mixins/base/material.ts) 选择材质后，[磨砂亚克力](pieces/mixins/surface-material/frostedAcrylic.ts) 生成宿主与装饰层声明。圆角由 boundary 单独提供。

具体效果可以组合多个维度。[clickable](pieces/mixins/effects/clickable.ts) 的默认光标和可选按压位移在使用处展开 Atom。显式指定 `address` 时，具名 Token 在该宿主发布状态，后代可以引用宿主的反馈。传入自定义光标时直接使用该值。提供 `focusColor` 才生成[焦点轮廓](pieces/tokens/focus.ts)，把轮廓变量和偏移交给 `boundary`。CSSRoot 提交后，浏览器按 `:focus-visible` 与主题材料计算轮廓。

`token(source)` 默认引用来源变量，继承来源地址、注册和扫描配置，合并追加状态。名称独立。`token(multiply(source, 2))` 的基础值是公式，公式中的变量引用沿依赖解析。

条件键可以是快捷名、直接写的 CSS 条件或用 `stateCondition()` 定义的变量。参数入口按 CSS 文本归一并保留首次位置。编译读取最终 Map。显式 `address` 固定默认值和状态的发布位置，省略时随各实际消费位置发布。全局材料显式使用 `:root`，同址声明顺序由声明系统处理。

计算工具组织值的依赖与输出，资源由对应内容对象按需提供。`color` 保留直接值、复用已有 Token，与 `oklch` 共用来源描述和通道调整。显式提供名称或配置时才定义新变量。[工具公约](pieces/functions/SPEC.md)

compileCSS 只返回字符串；cssRoot.mount 默认要求已有有效的 style#css-root，保留宿主前缀，内容未变不重写，编译或提交失败保留此前成功结果。显式 createHost 模式先编译成功，再创建缺失宿主；同名非 style 元素、不可用样式表或缺少文档直接报错。UIKitRoot 在读取子内容前使用此模式接入，文档级宿主由多个 Root 共享，不随组件退出删除。

## 文件职责

| 位置                                                          | 职责                                                                               |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| condition.ts                                                  | Condition、普通与主体状态地址展开、完整路径及 CSS 输出地址身份                     |
| state-condition.ts                                            | stateCondition() 构造可复用的 StateCondition 对象                     |
| state-condition-registry.ts                                   | 解析 Pieces 快捷名与显式 CSS 条件                         |
| key-definition.ts                                             | JSSKey 定义类型及无登记副作用的纯构造                                              |
| key.ts                                                        | 声明目标识别、原名与别名解析、显式登记自定义 Key                                   |
| custom-property-names.ts                                      | Token 与 Modification 共用的自动实体标识生成，可附加前缀                           |
| token/css.ts                                                  | CSS 名称、声明目标及编译准备操作；自动名称缓存不作为显式配置                       |
| token/args-parser.ts                                          | 创建参数归一为八个固定 key                                                         |
| operations/declare.ts                                         | 声明配对及危险手动入口；rules 内部复用，业务默认不手动调用                         |
| rule.ts                                                       | 声明组合、Rules 登记与句柄                                                         |
| atom.ts                                                       | 定义 `JSSAtom` 与 `atom(value, state?)`，内部 `mapAtom` 记录分支换算 |
| value-state.ts                                                | 通过 `parseValueState` 归一 Atom 和 Token 的状态表，先跳过 undefined 项，再按条件合并 |
| compiler/style-nodes-to-content-nodes/atom.ts                  | 在声明位置展开 Atom，记录选中的值，求值后执行分支换算 |
| content.ts                                                    | 定义递归 `JSSValuable` 输入与 `JSSValue` 对象协议，提供依赖读取和对象构造               |
| token/index.ts                                                | Token 创建、参数与类型的公开入口                                                   |
| token/core.ts                                                 | 创建变量身份，分别提供基础定义和消费引用                                           |
| token/compilation.ts                                          | 准备各位置的变量定义及引用，接入状态省略和注册                                     |
| token/declare.ts                                              | 显式赋值基础、根据地状态发布、消费者改绑与精确撤销                                 |
| token/registration.ts                                         | CSS @property 的按需注册、替换与消费者退出                                         |
| operations/modify.ts                                          | Modify 双方协议、材料校验、领域应用策略与操作内容构造                              |
| token/modify.ts                                               | 执行已选应用、按需修改步骤、结果消费与撤销；引用公共声明                           |
| modification.ts                                               | Modification 的 type/detail 定义、内置颜色转译、独立声明与应用材料                 |
| css-function.ts                                               | 提供按需 CSSFunction 定义，调用接收 `JSSValuable` 实参并返回 `JSSValue`              |
| rule-registry.ts                                              | 单一源规则账本与登记句柄，内部共享                                                 |
| css-root.ts                                                   | 三步编译、CSS 宿主提交及已提交样式效果同步                                          |
| token/scope.ts                                                | 收集单个实例的 Token 覆盖并交给材料作用域                                           |
| token/style-value-scope.ts                                    | 缓存实例材料的 CSS 字段，随局部样式提交和释放本次需求                                 |
| style-commit.ts                                              | 按规则快照关联扫描和成功提交，交接上次提交的清理动作                              |
| compiler/contracts.ts                                         | 公开的节点、查询与内容访问协议；实现依赖这些声明                                   |
| compiler/rules-to-style-nodes.ts                              | 将 Rules 展开为有序 JSSStyleNode 队列，按 Key 提供的缩写规则拆分声明                                              |
| compiler/style-nodes-to-content-nodes/compilation.ts          | 组合三项编译账本，编排访问、资源发布、波末核验、聚合和输出                         |
| compiler/style-nodes-to-content-nodes/node-compilation.ts     | 受影响节点队列、角色进度、输入失效、单次内容链访问、完成判断及内容节点结果         |
| compiler/style-nodes-to-content-nodes/resource-compilation.ts | 内容激活、当前 Rules 身份关联、key/content实际消费合并、失效资源退出与同址完整提交 |
| compiler/style-nodes-to-content-nodes/join.ts                 | 同址贡献收集、回调前输入快照、位置内容视图、连接、历史撤销与最新输出选择           |
| compiler/ast-controller.ts                                    | 节点变化与顺序事实、节点查询、实际内容记录与位置视图读取、声明编辑及撤销生命周期   |
| compiler/compiled-content.ts                                  | Join 与状态配方读取的中性位置内容视图，不重新求值原内容                            |
| compiler/content-nodes-to-css-string.ts                       | 读取已编译内容，并按 JSSContentNode 队列顺序输出 CSS 字符串                         |
| key-registry                                                  | 按直接用途组织现成 Key 与分类字面量；背景独立，边框/轮廓/盒阴影归统一外框          |
| key-registry/index.ts                                         | 静态汇总唯一 keyRegistry；字符串查找直接依赖完整表，显式扩展写入同一表             |
| pieces/conditions                                             | 可复用的主体 StateCondition；组件可另行创建局部条件                                |
| pieces/conditions/profile.ts                                  | 共享外观、语气、存在感和尺寸条件，只匹配 data 属性，不携带组件配方                 |
| pieces/conditions/interaction.ts                              | 焦点、悬停、按下、禁用、可用和加载条件                                             |
| pieces/conditions/environment.ts                              | 暗色主题标记与减少动效偏好的共享 StateCondition                                    |
| pieces/tokens                                                 | 描述自身视觉作用与尺度的现成 Token；组件选择材料，不由材料识别组件类型             |
| pieces/tokens/size.ts                                         | 控件尺寸基准                                                                      |
| pieces/tokens/custom-unit/index.ts                            | 汇总自定义单位                                                                    |
| pieces/tokens/custom-unit/element-size/index.ts               | 定义自身与父元素的宽高单位，成对注册变量，按最终引用关联主体与实例字段            |
| pieces/tokens/custom-unit/element-size/size-observer.ts       | 匹配消费元素，按测量目标共享观察，写入与释放内联变量                              |
| pieces/mixins/base/ | 表达基础印象，例如 space 表达留白，material 表达材质 |
| pieces/mixins/effects/ | clickable 和 shrinkableText 提供可直接组合的具体效果 |
| pieces/mixins/surface-material/ | 磨砂亚克力的配方、默认参数与实例预览 |
| pieces/functions                                              | 提供混色、算术和相对颜色等计算工具                                                   |
| pieces/functions/calc.ts                                      | 保存操作数依赖，构造 CSS calc 算术表达式                                           |
| pieces/functions/oklch.ts                                     | OKLCH 公开入口，解释完整通道、来源描述或来源加通道调整                            |
| pieces/functions/color.ts                                     | 解释颜色输入，按配置创建 Token，供混色和着色声明复用                               |
| pieces/functions/relative-color.ts                            | 识别来源描述、构造相对颜色与通道表达式，按配置建立独立变量                         |
| pieces/functions/SPEC.md                                      | 说明值组合工具的输入、输出及其与资源定义的关系                                       |
| pieces/token-factory                                          | 按结构生成列表、动画、阴影等样式值及动画帧资源                                     |
| pieces/token-factory/list.ts                                  | 保存有序列表输入，构造 `JSSValue` 并保留空格序列的拆分信息                           |
| pieces/token-factory/animation.ts                             | 提供按需帧定义，构造用于动画简写的 `JSSValue`                                         |
| pieces/tokens/color/roles.ts                                  | 供组件在自身选择器中赋值的共享颜色角色                                             |
| pieces/mixins                                                 | 把完整效果转换成声明组合                                                           |
| test                                                          | 验证 Style System 多文件协作与完整业务流程                                         |
| test/helpers                                                  | 流程测试复用的辅助代码，不进入生产导出                                             |
| test/fixtures                                                 | 测试使用的固定参考数据                                                             |
| docs                                                          | 面向使用和设计阅读的对象契约                                                       |

`index.ts` 公开规则、声明、`JSSValuable` 与 `JSSValue`、Atom、Token、修改、CSSFunction、动画及共享 Pieces。Token 的公开导出由 `token/index.ts` 汇总，底层变量准备和定义关联属于内部编译。[API 参考](docs/样式系统API参考.md)

Key 文件的用途边界与收录依据见 [Key 注册表文件职责](docs/Key注册表文件职责.md)。
现役预置表包含 545 个属性、87 个用途文件；废弃、前缀及未满足收录证据的项不预置。
这不限制调用方通过合法原生名称、自定义属性或显式登记扩展声明目标。

## 内容扩展与位置记录

公开扩展的输入、返回、同步位置、等待和撤销结果见[内容扩展与AST编辑.md](docs/behaviors/内容扩展与AST编辑.md)。本节记录当前机制，不将节点字段、内部数量或算法固定为对外承诺。

### 节点队列

```ts
interface JSSStyleNode {
  atomBranch?: AtomBranch
  conditionPath: {
    targetConditionPath: Condition[]
    stateConditionPath: StateCondition[]
  }
  key: JSSKey | undefined
  content: unknown
  compileRevision: number
  deferredReason?: Error
  resourceAddress?: string
  productTag?: object
}
```

队列位置决定 Rule 声明顺序。`targetConditionPath` 表示 `.button`、`@media` 等普通条件地址；`stateConditionPath` 直接保存当前主体的 StateCondition 对象。快捷名在 Atom 和 Token 的参数入口查表，编译器读取对象的 header 合成输出地址，不再次解释名称或推断状态。

### Compiler 的职责边界

Compiler 读取 Key 和样式值提供的能力。添加一个缩写时，由 Key 描述子属性、位置映射和可独立使用的字面量。Mixin 在调用时返回声明，具体倍率换算留在使用处。编译器不按属性名或组件用途分支。

每个 `JSSStyleNode` 的 Key 和 Content 各有编译位置。编译器通过 `dependencies` 扫描依赖，执行对象提供的扫描及编译回调。`onCompile` 通过 Controller 操作节点，返回 `void`。所有角色完成后，输出器从 `JSSContentNode` 读取可用的 `toCSSString`。

重构时容易混淆三种关系，回归用例见[声明求值与状态组合](docs/behaviors/声明求值与状态组合.md)。

| 需要区分的关系 | 重构时要避免的错误 | 当前分工 |
| --- | --- | --- |
| 原始声明与派生节点 | 按拆出的长属性或状态分支分别执行生产器，同一条声明得到不同值 | 同一轮按原始声明共享求值记录，每个分支单独保存选值 |
| 直接消费与表达式依赖 | 用原始输入和 Token 的对象相等性判断消费位置，延迟函数遮住了直接引用 | 先读出延迟值，再由 Token 核对定义地址、等待状态回调并决定省略范围 |
| 共享来源与具体用法 | 将换算后的长度当成原始倍率，或把共享依赖当成循环 | Atom 按原值选择状态，再按各自用法换算。循环检查只追踪当前依赖链 |

Atom 在消费位置展开整条声明，保留外层条件和各操作数的选择器权重。默认分支排除已由状态分支覆盖的组合。Token 的基础值包含 Atom 时，保留变量绑定，在变量实际输出位置展开。浏览器决定最终层叠结果。

```text
Rules → JSSStyleNode[] → 逐波编译并改写当前队列 → JSSContentNode[] → CSS string
```

编译器调用 `onCompile(context, ast)`：`JSSCompileContext` 提供本次声明角色开始时的输入，`ASTController` 提供本次编译共用的队列操作。两者分别传入，不把当前位置绑定在 Controller 上。

```ts
onCompile(context, ast) {
  ast.insert(
    { before: context.node, conditionPath: context.conditionPath },
    ['width', '8px'],
    { owner: context.node },
  )
}
```

`context.node` 是可改写节点引用，`conditionPath`、`key`、`content` 是角色开始时的输入快照；改写 `node` 不改变这些快照。`context.input` 是当前被通知的内容对象，嵌套内容各自取得自己的通知上下文。`role` 区分声明目标与声明内容。设定内容及 `dependencies` 沿用声明角色的输入快照。`context.session` 是本次编译的不透明稳定身份，供消费者保存私有状态。Controller 不携带以上字段，也不携带当前编译波。

## 节点查询编辑与撤销

当前Controller把这些操作交给同一编译会话；公开参数及可观察效果由[内容扩展与AST编辑.md](docs/behaviors/内容扩展与AST编辑.md)负责：

| 目的               | 调用                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| 设定当前内容       | `setContent(context, content)`；只改写本次通知的内容位置，不覆盖外层声明或其他消费位置；显式 undefined 使此处不输出 |
| 查询有序节点       | `search({ key, conditionPath, productTag, resourceAddress })`；字段可省略，多个字段取交集                           |
| 判断节点存在       | `has(query)`；复用 `search` 的查询语义                                                                              |
| 选择指定地址的声明 | `findDeclaration(query, accept)`；在可接受候选中选择有效项                                                          |
| 查询实际消费       | `usesContent(node, input)`；读取当前key/content实际访问，不把历史替代记录当存活消费                                 |
| 插入声明           | `insert({ before, conditionPath }, [key, content], { owner, identity, productTag, resourceAddress })`               |
| 调整位置           | `move(node, { before: anchor })` 或 `move(node, { after: anchor })`                                                 |
| 撤销节点           | `remove(node)`；失去全部来源的产物随之撤销                                                                          |
| 只退出输出         | `remove(node, { from: 'output' })`；保留来源关系，不触发撤销清理                                                    |
| 登记依赖           | `depend(product, { owner })`；显式指定依赖者，成为产物来源                                                          |
| 解除单个依赖       | `release(product, { owner })`；只退出该来源，共享产物保留到最后来源退出                                             |
| 注册撤销清理       | `onRemove(node, () => { ... })`                                                                                     |

`search` 按属性名匹配 Key、按规范化输出地址匹配条件路径；结果保持队列顺序，不改变来源。`nodes()` 是内部逃生舱，仅提供队列快照，常规查询使用 `search`。findDeclaration在指定地址按有效优先关系选择声明，可通过谓词排除加工产物。Token按指定根据地取得声明；修改步骤由Token组织。

插入的位置与 `[Key, content]` 声明分别传入；来源和查询标识放在第三个参数。`before` 与 `after` 互斥，锚点、条件路径和来源 `owner` 都必须显式传入。位置锚点与来源独立。每次插入紧邻指定锚点；连续向后生成并保持调用顺序时，以上次返回节点作为下次锚点，不维护隐藏的插入游标。`move` 把节点放到紧邻锚点的位置，不改变地址与来源。

节点的内容身份未变但编译前提改变时，递增 `node.compileRevision` 使旧编译及同址聚合结果失效。无法继续时写入 `node.deferredReason`，或使用快捷方法 `defer(node, message)`；每次尝试前清除旧原因，后续波继续推进未完成的内容，不重复调用已经执行的对象生命周期，也不撤回已执行的内容设定或队列操作。队列无进展时报告原因。`setContent` 仅在对应同步通知内有效，旧上下文不能继续操作位置记录。内容对象的 `compileWaveIndex` 指定最早编译波；当前波次由编译器内部掌握，不进入上下文或 Controller。激活只由编译器内部处理，引用环和超过上限的内容链会明确失败。

当前消费者用context.session作为私有WeakMap键，编译会话的身份与公开改写效果见[内容扩展与AST编辑.md](docs/behaviors/内容扩展与AST编辑.md)。

## 表达式解析与 Token 声明

`content.ts` 提供公共 `JSSValuable`、`JSSValue` 和依赖读取协议。计算对象的输出函数读取已解析子项。`joinTokens` 默认用逗号连接，可选择空格序列或指定分隔符。空格序列保留原始项，方向属性可递归拆分嵌套序列。每个声明角色记录本次内容访问，最终输出与同址聚合读取该位置的结果。

`token/core.ts` 分别提供变量引用和基础内容。`token/compilation.ts` 在引用时接入变量的注册及声明，并在必要时为直接消费的属性处理省略状态。`token/declare.ts` 按实际声明维护依赖、消费者与撤销。编译器逐波处理节点和新增资源，扫描回调产生的修改也进入队列。确立有效基础后，修改步骤按声明顺序连接，最后稳定同址贡献并输出 CSS。

`JSSContentNode` 是编译完成的声明，保留输出地址、JSSKey、内容对象及子内容编译结果。其 `conditionPath` 已合并 target/state，描述最终 CSS 嵌套位置。同址同名至少两项在稳定队列中默认形成逗号组合内容，或调用组内唯一显式 Key `join`。若结果带待编译内容，继续进入编译波。输出器读取最终队列的已编译内容，有文本时生成声明，缺值时省略声明，再按地址组织 CSS 条件块。

相关实现包括 [Rule](rule.ts)、[JSSKey](key.ts)、[JSSValue](content.ts)、[Token](token/core.ts)、[Rules 到样式节点](compiler/rules-to-style-nodes.ts)、[样式节点到内容节点](compiler/style-nodes-to-content-nodes/compilation.ts)、[CSS 输出](compiler/content-nodes-to-css-string.ts) 与 [CSSRoot](css-root.ts)。正式入口覆盖见 [内容编译波测试](test/内容编译波遍历及插入节点.test.ts) 和 [样式登记与依赖测试](test/样式登记经依赖解析生成CSS.test.ts)。

`remove(node, { from: 'output' })` 只移除输出位置，保留其来源和产物；`remove(node)` 撤销节点，并删除失去全部来源的后继。待入队依赖只接受仍存活的来源，共享资源不会因一个消费者消失而被撤销。节点插入和移动统一由 ASTSession 执行。

内容访问会调用 `prepareToken` 准备变量声明与引用。修改材料通过 `cssPreparation` 接入。领域代码通过通用 AST 查询和编辑处理归属与顺序。

内容编译按角色保存实际访问，输入或地址签名改变后重访。ResourceCompilation只对失效onFirstScan资源解除来源；暂缓角色完成前保留已取得资源，不按revision清空普通产物。Token的根据地绑定及注册消费者复用usesContent/release清理，不建立另一套内容引用图。

Token 的注册配方使用 `resourceAddress` 查找同址资源、`productTag` 区分对象身份，并组合 `search`、`depend`、`remove`、`insert`。同一对象的活跃消费者复用现存产物；不同对象首次消费替换同址注册。旧对象在本次激活期内再次消费不会反过来覆盖新注册；其全部消费者撤销后可重新激活。该激活期由 Token 自己保存，不由 Controller 管理。

## 实例覆盖

静态规则由 `cssRoot.mount` 提交。实例覆盖由 `bindStyleConfig` 在组件的同步样式解释作用域收集。`Token.set` 以目标变量记录覆盖，字符串和数字直接传给 Piv，样式材料先由 `StyleValueScope` 编译其依赖，再将结果作为内联 CSS 标量。配置清空时撤销内联覆盖，材料退出或卸载时释放局部样式和资源。其他实例继续使用各自的值。

## 元素尺寸自定义单位

`sw`、`sh`、`pw`、`ph` 是可用于尺寸、间距等长度值的自定义单位。`element-size/index.ts` 为每对单位指定测量目标，按需注册成对的 `@property` 规则。`visitContent` 通过 `onScan` 交付当前声明位置和通用 AST。单位按快照登记一次提交动作，按声明顺序读取内容并把所得字符串交回 CSS 输出器。只保留实际读取且出现在结果中的单位，避免同址组合放弃 Token 后仅凭同名文本启动观察。`compileRules` 与 `compileCSS` 只返回 CSS 字符串，编译失败时丢弃本次应用。

尺寸能力从声明的 Path 还原并校验主体选择器。提交成功后先接入新来源，再释放旧来源，CSS 文本相同也会交接。尺寸能力沿现有 CSS 定义的消费者关系确认每个字段的来源，分开处理不同地址的同名变量。

实例材料只在使用尺寸的字段的 `var()` 内加一段可区分来源的 CSS 注释。插入元素时按标记缩小查找范围，随后通过 `element.style.getPropertyValue` 核对字段名、值和有效来源。原生 DOM 写入、覆盖和恢复在 MutationObserver 通知时生效。没有额外的 DOM 属性或组件回调。Piv 无须读取或执行 Token 能力。

`element-size/size-observer.ts` 按文档共享 MutationObserver 和 ResizeObserver。普通主体按变更子树重查，兄弟和结构条件带上同级范围，跨树关系按相关选择器重查。实例随真实节点插入、移除和换父更新。观察对自身与父级按被测 Element 复用，以 `borderBoxSize` 和被测对象的书写模式得出物理宽高。消费元素接收当前尺寸百分之一的像素值。最后一个尺寸来源退出时清除该组内联变量，最后一个目标引用退出时停止测量，文档无静态或实例需求时释放变动监听。

## 状态与变量接入

状态按 Token.state 的 Map 次序发布。快捷名映射不改写选择器，不添加 :where()，也不提供优先级；条件保留自身 CSS 特异度，同权重时按定义顺序层叠。可观察结果由[states与条件选择.md](docs/behaviors/states与条件选择.md)负责。

Token 在定义地址选择有效基础，修改链按声明位置连接。选择门保存原地址的条件选择，阶段结果引用前序 CSS 内容。每步结果可能借助辅助变量。晚到内容顺序、局部基础和继承结果见 [Token 的定义组合与 modify](docs/behaviors/Token的定义组合与modify.md)。

操作入口通过FNKit的DataShape/matchShape读取自然材料，modify按变化材料的领域选择应用；定义组合由普通函数完成。校验和转译留在操作领域。协议的公开输入与拒绝边界见[rule与rules的登记和撤销.md](docs/behaviors/rule与rules的登记和撤销.md)，不要求信息体知道操作实现。

当前同址聚合收集获选贡献的有序内容视图，保留输入内容时读取原位置已编译内容，改写content后由结果位置消费新内容。JSSContentNode输出只读已完成内容，不重新运行生产函数；位置视图与编译记录的共享方式是当前实现，join的外界扩展结果由[rule与rules的登记和撤销.md](docs/behaviors/rule与rules的登记和撤销.md)负责。

## Button 接入

Button.style.ts 拥有 Button 具体颜色、分类条件及公开控制点。共享基础材料和普通转换函数留在 Style System；组件选择来源、地址及自身差异。表面、内容、边线等用途通过普通函数与具体 Token 表达，不放进 Token 的内置用途成员表。

阴影公共材料按几何尺度提供档位，Button 自己选择外观与交互所用阴影。Button 的 padding 比例同样属于组件布局，不由公共间距材料代管；独立 Token 定义分别命名并引用，计算表达式仍可直接组合。

组件分类仍通过 appearance、tone、size、status 等协议表达；组件的 Variant Props 不等于 Token 内置变体。布局、禁用反馈、按压和焦点由通用效果解释，视觉策略仍由组件选择。Button 静态导入样式，UIKitRoot 在读取子内容前同步 mount；底层使用方仍可显式提交源账本。

## 验证

本轮验证覆盖 parser 归一、直接值输出、嵌套引用、状态地址、自动命名、注册、onFirstScan 晚到修改及操作撤销。应覆盖引用出现在 modify 前后的相同身份，以及激活多波后才出现的修改，不以固定波数验证完成。

现有规则登记、内容扩展、资源共享、提交失败保护及浏览器层叠的独立行为继续保留。组件验证覆盖分类与状态交集及局部主题覆盖，不能以文档更名当作代码迁移或浏览器验证已经完成。
