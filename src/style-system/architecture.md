# Style System 架构

本文件说明样式声明、内容编译和实例覆盖怎样交接。对象定义、使用接口和可观察行为见 [Token 设计](docs/Token设计.md) · [API 参考](docs/样式系统API参考.md) · [行为索引](docs/behaviors/__spec.md)。

## 全局字体族

[字体族由全局唯一定义](../../docs/style/CSS架构.md#字体族由全局唯一定义)。Reset 与 UIKitRoot 同属全局层，UIKitRoot 提供正文环境，Reset 可以为 `code`、`pre` 等原生标签定义代码环境。组件通过语义标签激活环境并继承其字体族，独立绘制时读取宿主计算值。只有用户明确指定的场景可以例外。

## 从定义到浏览器

```text
Condition + Declaration(声明目标, JSSValuable) → Rules
CSSRoot → Compiler → CSS 与待执行的提交动作 → CSSRoot 写入宿主
```

[Compiler](compiler/index.ts) 负责从规则到 CSS 的完整编译。只取文本时调用 `compileRules`。挂载和实例样式通过 `compileForCommit` 提供准备回调，由 Compiler 在生成文本前用本次快照和声明调用它。提交准备可以通过 `materializeDeclaration` 读取并保留声明的输出，避免格式化两次。CSSRoot 在编译成功后写入宿主并执行提交动作。

Pieces 提供共享值和效果。计算工具和 `atom()` 生成记录依赖的 `JSSValue`。`token()` 创建独立变量，定义时登记完整名称与可选分支，直接引用得到 `var()`，调用得到由浏览器选择结果的 CSS `if()` 表达式。`state` 只在构造期间按名称或分支名取得调用能力。

[名称登记](token/names.ts) 对完整名称和分支统一判重。`token()` 的 `state` 与 `atom()` 共用 [值构造入口](token/value-state.ts)，逐键调用 `tokenByName` 取得选择能力。未登记的键在构造时跳过，后续登记无法补上。检查缺失分支时从这次查找确认键和定义顺序，再查消费位置是否取得了值。实例声明通过 `tokenTarget` 只接受完整名称。

组件或插件已知的输入由实际宿主提供，浏览器条件由 `conditionToken` 在消费位置提供。结构关系、伪元素、支持性和起始样式可以限定整个声明的地址。例如 [Popover](../components/plugins/kits/Popover/popover.style.ts) 只在关闭时提交 `display: none !important`，打开后交还宿主自己的显示方式。

[样式入口](index.ts)公开[基础 Mixin 与具体效果](../../docs/style/Mixin设计.md#mixin-能力索引)。Mixin 按印象分类，可以使用相同的 CSS 属性，也可以相互复用。例如 `clickable` 调用 `boundary` 生成焦点轮廓。组件在同一次 `rules()` 调用中组合这些声明与原生属性。

组合时保留必要的顺序与作用范围。例如 `size` 先写逻辑尺寸，再写物理宽高，竖排时允许 `minWidth` 接管同轴的 `minBlockSize`。`paint.bg` 只设置背景色，保留 `material` 生成的图层。`elevation` 决定合成后的整体不透明度与阴影。

[space](pieces/mixins/base/space.ts) 在流内规则中提供块方向外距，数字按基础间距换算，表达式直接使用。行向外距和内距独立生效。[material](pieces/mixins/base/material.ts) 选择材质，圆角由 boundary 提供。

[clickable](pieces/mixins/effects/clickable.ts) 用可用的交互环境选择光标和按压位移。需要焦点提示时，通过 [focus](pieces/tokens/focus.ts) 提供边界材料。

`token(source)` 引用来源变量，定义独立命名。State 已经在来源定义时转换为表达式。固定 `address` 指定求值位置，缺省时随实际消费位置发布。`'<scan-target-path>'` 显式选择本次消费地址，覆盖派生定义继承的固定地址。区域内重新给环境赋值，只影响在该处或后代求值的表达式。

计算工具组织值的依赖与输出，资源由对应内容对象按需提供。`color` 保留直接值、复用已有 Token，与 `oklch` 共用来源描述和通道调整。显式提供名称或配置时才定义新变量。[工具公约](pieces/functions/SPEC.md)

compileCSS 只返回字符串；cssRoot.mount 默认要求已有有效的 style#css-root，保留宿主前缀，内容未变不重写，编译或提交失败保留此前成功结果。显式 createHost 模式先编译成功，再创建缺失宿主；同名非 style 元素、不可用样式表或缺少文档直接报错。UIKitRoot 在读取子内容前使用此模式接入，文档级宿主由多个 Root 共享，不随组件退出删除。

## 文件职责

| 位置                                                          | 职责                                                                               |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| condition.ts | 解释规则的 CSS 路径 |
| state-condition.ts                                            | stateCondition() 构造可复用的 StateCondition 对象                     |
| token/names.ts | 完整名称和分支统一判重并登记，State 构造时取得调用能力 |
| key-definition.ts                                             | JSSKey 定义类型及无登记副作用的纯构造                                              |
| key.ts                                                        | 声明目标识别、原名与别名解析、显式登记自定义 Key                                   |
| custom-property-names.ts                                      | Token 与 Modification 共用的自动实体标识生成，可附加前缀                           |
| token/css.ts                                                  | CSS 名称和声明目标；自动名称缓存不作为显式配置                       |
| token/args-parser.ts                                          | 归一基础内容、名称和变量配置，State 不进入配置结果                                                         |
| operations/declare.ts                                         | 声明配对及危险手动入口；rules 内部复用，业务默认不手动调用                         |
| rule.ts                                                       | 声明组合、Rules 登记与句柄                                                         |
| atom.ts | 加载内置原生条件并公开 Atom |
| token/value-state.ts | 合并基础值与例外，按 Token 调用生成精确匹配或范围比较的表达式 |
| compiler/operation.ts | 在声明位置登记和读取编译准备操作，向缩写提供该声明的求值能力 |
| content.ts                                                    | 定义递归 `JSSValuable` 输入与 `JSSValue` 对象协议，提供依赖读取和对象构造               |
| token/index.ts | 加载内置原生条件，公开 Token、条件构造、实例声明和编译协作接口 |
| token/conditionToken.ts | 配置普通 Token，扫描时按消费地址补充匹配条件下的值 |
| pieces/tokens/context.ts | 共享环境定义与内置交互状态 |
| token/core.ts                                                 | 创建变量身份，分别提供基础定义和消费引用                                           |
| token/compilation.ts | 准备变量定义、注册与引用 |
| token/declare.ts | 解析固定地址和扫描地址，处理显式赋值、消费者改绑与撤销 |
| token/registration.ts                                         | CSS @property 的按需注册、替换与消费者退出                                         |
| operations/modify.ts                                          | 校验修改材料并选择应用策略，交给 Token 创建操作                              |
| token/modify.ts                                               | 创建修改操作，执行已选策略并处理结果消费与撤销                           |
| modification.ts                                               | Modification 的 type/detail 定义、内置颜色转译、独立声明与应用材料                 |
| css-function.ts                                               | 提供按需 CSSFunction 定义，调用接收 `JSSValuable` 实参并返回 `JSSValue`              |
| rule-registry.ts                                              | 单一源规则账本与登记句柄，内部共享                                                 |
| css-root.ts                                                   | 请求编译、CSS 宿主提交及已提交样式效果同步                                          |
| token/scope.ts                                                | 将完整名称映射到实例样式字段，在同步配置中收集覆盖并区分标量与样式材料               |
| token/style-value-scope.ts                                    | 为实例创建读取函数，按需缓存材料的 CSS 字段并向宿主登记清理                                 |
| style-commit.ts                                              | 按规则快照关联扫描和成功提交，交接上次提交的清理动作                              |
| compiler/index.ts | 对外公开编译、提交准备时的声明读取和扩展协议 |
| compiler/compile.ts | 隔离规则快照，编排编译、提交准备和 CSS 输出 |
| compiler/contracts.ts                                         | 公开的节点、查询与内容访问协议；实现依赖这些声明                                   |
| compiler/rules-to-style-nodes.ts                              | 将 Rules 展开为有序 JSSStyleNode 队列，按 Key 提供的缩写规则拆分声明                                              |
| compiler/style-nodes-to-content-nodes/compilation.ts          | 组合三项编译账本，编排访问、资源发布、波末核验、聚合和输出                         |
| compiler/style-nodes-to-content-nodes/node-compilation.ts     | 受影响节点队列、角色进度、输入失效、单次内容链访问、完成判断及内容节点结果         |
| compiler/style-nodes-to-content-nodes/resource-compilation.ts | 内容激活、当前 Rules 身份关联、key/content实际消费合并、失效资源退出与同址完整提交 |
| compiler/style-nodes-to-content-nodes/join.ts                 | 同址贡献收集、回调前输入快照、位置内容视图、连接、历史撤销与最新输出选择           |
| compiler/ast-controller.ts                                    | 节点变化与顺序事实、节点查询、实际内容记录与位置视图读取、声明编辑及撤销生命周期   |
| compiler/compiled-content.ts | 同址聚合读取编译后的位置内容 |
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

打包时需保留 Token 入口和共享环境模块的登记副作用，否则只导入具名函数时，字符串简写会丢失来源。局部环境由消费者静态导入对应的样式模块。例如拖放示例导入接收区的样式定义后才构造状态表达式。

`index.ts` 公开规则、声明、`JSSValuable` 与 `JSSValue`、Atom、Token、修改、CSSFunction、动画及共享 Pieces。列表、阴影和过渡分别用 `joinTokens`、`shadowValue` 和 `transitionValue` 组合。Token 的公开导出由 `token/index.ts` 汇总，底层变量准备和定义关联属于内部编译。[API 参考](docs/样式系统API参考.md)

Key 文件的用途边界与收录依据见 [Key 注册表文件职责](docs/Key注册表文件职责.md)。
现役预置表包含 545 个属性、87 个用途文件；废弃、前缀及未满足收录证据的项不预置。
这不限制调用方通过合法原生名称、自定义属性或显式登记扩展声明目标。

## 内容扩展与位置记录

公开扩展的输入、返回、同步位置、等待和撤销结果见[内容扩展与AST编辑.md](docs/behaviors/内容扩展与AST编辑.md)。本节记录当前机制，不将节点字段、内部数量或算法固定为对外承诺。

### 节点队列

```ts
interface JSSStyleNode {
  conditionPath: {
    targetConditionPath: Condition[]
  }
  key: JSSKey | undefined
  content: unknown
  compileRevision: number
  deferredReason?: Error
  resourceAddress?: string
  productTag?: object
}
```

`targetConditionPath` 保存选择器、媒体查询等实际规则地址。值的条件选择直接进入表达式。

### Compiler 的职责边界

Compiler 读取 Key 和样式值提供的能力。添加一个缩写时，由 Key 描述子属性、位置映射和可独立使用的字面量。Mixin 在调用时返回声明，具体倍率换算留在使用处。编译器不按属性名或组件用途分支。

每个 `JSSStyleNode` 的 Key 和 Content 各有编译位置。编译器通过 `dependencies` 扫描依赖，执行对象提供的扫描及编译回调。`onCompile` 通过 Controller 操作节点，返回 `void`。所有角色完成后，输出器从 `JSSContentNode` 读取可用的 `toCSSString`。

编译器通过 Token 入口请求解析声明或变量引用，Token 自行处理注册、定义和消费。节点访问以原始声明为单位共享生产器的求值结果，其他声明和下一次编译重新求值。条件值直接组合，编译器只沿依赖链求值。例子见 [Atom 测试](atom.test.ts) 和 [浏览器验证](atom.browser.test.ts)。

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

`token/core.ts` 提供变量引用和基础内容。`token/compilation.ts` 接入变量注册及声明，`token/declare.ts` 按实际声明维护依赖、消费者与撤销。修改步骤按声明顺序连接。

`JSSContentNode` 保留输出地址、JSSKey、内容对象及子内容编译结果。同址同名内容默认按逗号组合，或交由显式 Key 的 `join` 处理。输出器按最终地址组织 CSS 条件块。

相关实现包括 [Rule](rule.ts)、[JSSKey](key.ts)、[JSSValue](content.ts)、[Token](token/core.ts)、[Rules 到样式节点](compiler/rules-to-style-nodes.ts)、[样式节点到内容节点](compiler/style-nodes-to-content-nodes/compilation.ts)、[CSS 输出](compiler/content-nodes-to-css-string.ts) 与 [CSSRoot](css-root.ts)。正式入口覆盖见 [内容编译波测试](test/内容编译波遍历及插入节点.test.ts) 和 [样式登记与依赖测试](test/样式登记经依赖解析生成CSS.test.ts)。

`remove(node, { from: 'output' })` 只移除输出位置，保留其来源和产物；`remove(node)` 撤销节点，并删除失去全部来源的后继。待入队依赖只接受仍存活的来源，共享资源不会因一个消费者消失而被撤销。节点插入和移动统一由 ASTSession 执行。

内容访问会调用 `prepareTokenContent` 准备变量声明与引用。修改材料通过 `cssOperation` 登记，准备回调仅由编译器执行。领域代码通过通用 AST 查询和编辑处理归属与顺序。

内容编译按角色保存实际访问，输入或地址签名改变后重访。ResourceCompilation只对失效onFirstScan资源解除来源；暂缓角色完成前保留已取得资源，不按revision清空普通产物。Token的根据地绑定及注册消费者复用usesContent/release清理，不建立另一套内容引用图。

Token 的 CSS 属性注册按需发布。活跃消费者复用注册产物，最后一个消费者退出时撤销。`@property` 的类型、继承和初值独立于定义阶段的名称登记。

## 实例覆盖

静态规则由 `cssRoot.mount` 提交。`declareTokenStyles` 按完整名称（如 `size`）找到各 Token，将键转换为 CSS 变量名，保留字段的标量或 Source。Piv 在应用 `style` 时逐项读取来源。普通声明对象的键仍是 CSS 属性名。`bindStyleConfig` 提供同步配置解释与组件清理时机，`createTokenStyleReader` 按实例收集覆盖、准备局部材料并登记清理。`Token.set` 以目标变量记录覆盖，字符串和数字直接传给 Piv，样式材料先由 `StyleValueScope` 编译其依赖，再将结果作为内联 CSS 标量。配置清空时撤销内联覆盖，材料退出或卸载时释放局部样式和资源。其他实例继续使用各自的值。

## 元素尺寸自定义单位

`sw`、`sh`、`pw`、`ph` 是可用于尺寸、间距等长度值的自定义单位。`element-size/index.ts` 为每对单位指定测量目标，按需注册成对的 `@property` 规则。`visitContent` 通过 `onScan` 交付当前声明位置和通用 AST。单位按快照登记一次提交动作，按声明顺序读取内容并把所得字符串交回 CSS 输出器。只保留实际读取且出现在结果中的单位，避免同址组合放弃 Token 后仅凭同名文本启动观察。`compileRules` 与 `compileCSS` 只返回 CSS 字符串，编译失败时丢弃本次应用。

尺寸能力从声明的 Path 还原并校验主体选择器。提交成功后先接入新来源，再释放旧来源，CSS 文本相同也会交接。尺寸能力沿现有 CSS 定义的消费者关系确认每个字段的来源，按实际地址和消费关系建立观察。

实例材料只在使用尺寸的字段的 `var()` 内加一段可区分来源的 CSS 注释。插入元素时按标记缩小查找范围，随后通过 `element.style.getPropertyValue` 核对字段名、值和有效来源。原生 DOM 写入、覆盖和恢复在 MutationObserver 通知时生效。没有额外的 DOM 属性或组件回调。Piv 无须读取或执行 Token 能力。

`element-size/size-observer.ts` 按文档共享 MutationObserver 和 ResizeObserver。普通主体按变更子树重查，兄弟和结构条件带上同级范围，跨树关系按相关选择器重查。实例随真实节点插入、移除和换父更新。观察对自身与父级按被测 Element 复用，以 `borderBoxSize` 和被测对象的书写模式得出物理宽高。消费元素接收当前尺寸百分之一的像素值。最后一个尺寸来源退出时清除该组内联变量，最后一个目标引用退出时停止测量，文档无静态或实例需求时释放变动监听。

## 状态与变量接入

同一状态对象按键的枚举顺序构造嵌套选择，后项优先。一次调用中的映射按首个匹配分支选值。Button 通过 `plain` 选择圆角，通过 `loading` 和 `disabled` 选择光标。[Board](../components/kits/Board/styles.ts) 用 `board-material` 下的 `soft` 选择材质，单独的 `soft` 快捷键属于共享强调。

[conditionToken](token/conditionToken.ts) 用 `token(0, …)` 定义变量。每次 `onScan` 访问实际值时，按完整路径追加原生条件，在消费节点之后插入值 1，确保等权条件覆盖默认值。声明键和派生对象继承的回调不再插入。原有声明处理发布默认值 0，同址重复贡献沿用 CSS 自定义属性的合并规则。浏览器自行匹配，交互变化不触发重新编译。实例材料遇到显式扫描目标却缺少具体选择器时报告错误。详见[主体状态条件](docs/主体状态条件.md)。

Token 在定义地址选择有效基础，修改链按声明位置连接。选择门保存原地址的条件选择，阶段结果引用前序 CSS 内容。每步结果可能借助辅助变量。晚到内容顺序、局部基础和继承结果见 [Token 的定义组合与 modify](docs/behaviors/Token的定义组合与modify.md)。

操作入口通过FNKit的DataShape/matchShape读取自然材料，modify按变化材料的领域选择应用；定义组合由普通函数完成。校验和转译留在操作领域。协议的公开输入与拒绝边界见[rule与rules的登记和撤销.md](docs/behaviors/rule与rules的登记和撤销.md)，不要求信息体知道操作实现。

当前同址聚合收集获选贡献的有序内容视图，保留输入内容时读取原位置已编译内容，改写content后由结果位置消费新内容。JSSContentNode输出只读已完成内容，不重新运行生产函数；位置视图与编译记录的共享方式是当前实现，join的外界扩展结果由[rule与rules的登记和撤销.md](docs/behaviors/rule与rules的登记和撤销.md)负责。

## Button 接入

Button/styles.ts 定义外观、语气、加载环境和公开控制点。Button/Component.tsx 在根 Piv 的 `style` 中直接声明各项来源，缺省尺寸和强调读取共享 Token 的默认档位。禁用状态提供 1，撤销后由 `:disabled` 继续判断。一次 `rules()` 组合各项效果，`plain` 在布局属性处选择 `revert-rule`。共享基础材料和普通转换函数留在 Style System；组件选择来源、地址及自身差异。表面、内容、边线等用途通过普通函数与具体 Token 表达，不放进 Token 的内置用途成员表。

阴影公共材料按几何尺度提供档位，Button 自己选择外观与交互所用阴影。Button 的 padding 比例同样属于组件布局，不由公共间距材料代管；独立控制点通过 Token 对象引用，计算表达式仍可直接组合。

组件分类仍通过 appearance、tone、size、status 等协议表达；组件的 Variant Props 不等于 Token 内置变体。布局、禁用反馈、按压和焦点由通用效果解释，视觉策略仍由组件选择。Button 静态导入样式，UIKitRoot 在读取子内容前同步 mount；底层使用方仍可显式提交源账本。

## 验证

验证范围包括参数归一、直接值输出、嵌套引用、环境选择、自动命名、注册、onFirstScan 晚到修改及操作撤销。应覆盖引用出现在 modify 前后的相同身份，以及激活多波后才出现的修改，不以固定波数验证完成。

现有规则登记、内容扩展、资源共享、提交失败保护及浏览器层叠的独立行为继续保留。组件验证覆盖分类与状态交集及局部主题覆盖，不能以文档更名当作代码迁移或浏览器验证已经完成。
