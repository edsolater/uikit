# Piv 与 Dode

Piv 是 UIKit 对外的基础组件入口，管理声明来源与插件。
Dode 是本目录内部的元素实现，定义并消费 as、if 与底层 DOM 属性。
两者共同创建一个真实元素，不增加包装 DOM；Button、Card 等组件继续使用 Piv。

## Command

Piv 自身不建立 Kit 实例，不能用 `Piv.click` 寻址。操作所属组件时，查该组件 Controller 提供的方法。

## Props

[PivProps](Component.tsx) 提供 `label`、`shadowProps`、`use`。[宿主声明](Dode.tsx) 接收 `as`、`if`、`wrapOutside`、`children`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`。

## Token

Piv 没有专属 Token。具体组件的 README 列出自身的样式控制点。

## 职责边界

| 内容                        | 负责主体     | 处理方式                                                                       |
| --------------------------- | ------------ | ------------------------------------------------------------------------------ |
| wrapOutside | Dode | 首次创建时把宿主交给包裹函数，显隐复用完整结果。外层不重复接收宿主的根声明。 |
| as、if                      | Dode         | as 在首次实际创建时固定元素类型；if 按属性存在性启用显隐，同一元素跨显隐复用。 |
| label                       | Piv          | 合并实例名称列表，以空格连接为低优先级 aria-label，不传入 Dode。               |
| use、shadowProps             | 公共声明工具 | Kit 与 Piv 共用来源组织和逐层消费；Piv 使用结果交给 Dode。                     |
| id、class、style、htmlProps | Dode         | 将组织后的声明交给专用字段消费者，订阅 Source 并维护 DOM。                     |
| on、domRef                  | Dode         | 拥有事件绑定生命周期，完成字段绑定后按声明身份接入 domRef。                    |
| children                    | Dode         | 懒读取子内容 Source，规范化后插入已初始化的元素。                              |

PivProps 组合 Dode 的 DOM 属性契约与管理字段，不重复维护底层属性定义。
Piv 可以展开声明、组织 Plugin 来源，不承担 class token、CSS 字段、HTML 落点或事件描述符的解析。
Dode 不解释 label、shadowProps 来源容器或 plugin；label 只在 PivProps 声明。

### 底层响应式数据

Piv、Dode 和底层绑定可以消费上层传入的 UIKit State，并在实际读取处跟踪更新。它们不得为内部临时数据创建 State，包括使用 `createState`、`state` 或其他会新建 State 的包装。

内部数据需要主动写入并通知响应式消费者时，使用原生 Signal。只根据现有来源派生结果时，使用 Memo。无需通知消费者的临时数据使用普通变量。原生响应式能力统一通过 Foundation 接入。

## 声明与来源

Piv 使用 `components/tools/propsDeclaration` 组织直接声明、shadowProps 与 use 中的已构建 Plugin，形成合并 Props 读取视图，
Dode 从中读取 as、if 和 DOM 字段。创建前直接展开 Plugin 的补充声明，不运行业务 core，
因此 `addProps` 提交的 as/if 与 shadowProps 一样参与结构选择。
直接声明优先；shadowProps／use 数组后项优先，每份声明先于其嵌套 shadowProps。
as、if 选择最高优先级存在该属性的来源，保留显式 undefined；as 未取得标签时仍由元素创建入口缺省为 div，不回退到低优先级标签声明。
label 沿公共来源规则合并，接受 `MayArraySource<string | undefined>`，整体和列表项均可为 Source。非空名称以空格连接，undefined 项不产生文字；显式空字符串仍是已声明的空名称。Piv 和 Marker 共同复用名称解释入口，来源更新继续驱动原生名称与结构显示。

组件通过 KitOptions 声明定义职责 `componentDescription`，由 Kit 交给内部 Marker。结构查看优先标注非空 label，其次 componentDescription，都没有内容时默认不画自身框或标注，不用组件名补位，也不阻止有说明的后代。Marker 的显式 descriptionDisplay 优先：false 隐藏自身与后代范围，true 允许空框。Piv 始终只根据 label 设置低优先级 aria-label；清空 label 时移除该来源的原生名称，不用定义职责回填。

`ShadowProps` 表达 Piv 的补充声明，包含 as、if、domRef、use 及既有其他补充属性；children 仍由直接 Props 提供。公共声明入口以当前组件 Props 为参数，不再限于 Piv。
`addProps` 提交目标组件的补充声明；Plugin 不接收元素。上层 Kit 已接入的 Plugin 不由 Piv 重复展开，其尚未消费的字段继续交接。

消费权属于声明的本次传递链。本层读取后，子层正常解析不再认领该字段；本层重复读取仍可用，显式重新提供值形成新的声明。底层原始对象可共享，不要求原对象的任意读取或枚举操作模拟删除。节点累加字段只求值实际参与合并的来源。class 逐层累加类名，本层为空时仍保留补充类名。其他累加字段沿用显式 undefined 截断较低优先级声明的规则。

真实元素可用后，Dode 绑定最终 DOM 字段声明；直接声明保持高优先级位置。
各字段继续使用原有合并规则，不统一改成覆盖或拼接。

首次渲染初始化时，Piv 收齐直接 Props、shadowProps 和已构建 Plugin 提供的字段及来源位置。替换某一位置的声明对象时只读取初次登记的字段值。参见[实例创建时固定字段](../../../docs/guide/组件Props与Controller状态.md#实例创建时固定字段)。

id 在消费作用域读取当前合并结果，持续跟随来源替换和多声明合并；合并层不提前为 id 或 label 创建派生 Source。
id 消费者在原有 Effect 内读取字段 getter，列表按 JavaScript 字符串规则形成 DOM id；绑定释放时恢复原有 id。
class、style、htmlProps 的声明保留惰性读取，具体条件解析、有效字段选择和字段订阅由各自消费者负责。
被覆盖的 HTML/style 字段不继续订阅无效来源。

## as：创建时固定的元素身份

as 可以来自直接 Props、shadowProps 或 Plugin 声明，在首次实际创建元素时确定，默认 div。
之后来源变化不切换标签；if 关闭后重开也沿用首次确定的元素类型，不为 as 建立响应式分支。

## if：按声明启用的条件执行

if 表达“这个元素在什么条件下应当存在”。正常使用时，这个条件应当稳定；特殊情况下允许变化。日常交互中的频繁显示切换不是它的主要用途。

if 接受可解析的 Source，包括 State。输入形式与使用意图分开：传入 State 不代表值一定会变化，技术上支持变化也不代表将动态切换作为推荐用法。

调用方负责条件的语义与使用合理性，Dode 负责解析并执行条件，不检测变化频率或通过初始化快照冻结条件。

只有声明来源中存在 if 属性时才建立条件 DOM 输出，包括显式 if=undefined；未声明时直接创建，不建立条件计算或额外组件作用域。
首次条件为 false 或 undefined 时不创建宿主、不读取元素类型、不接入 domRef 或创建子组件；已激活能力的声明仍在结构解析阶段收集，但不会因此创建节点或执行节点接入。
首次变为 true 时创建并绑定元素；之后 false 向原生渲染器输出空值，true 输出同一元素，由渲染器移出或接回宿主及其子树，并保持父列表重排位置正确。Dode 不使用 Show，不在渲染器之外旁插元素或自行同步位置。
隐藏期间保留 DOM、字段绑定、事件和 children，Source 更新继续提交到脱离文档的同一元素；不会重复调用未变化的 domRef、重建子组件或重置用户输入。保持对象身份不意味着浏览器原生焦点或其他交互状态在脱离文档后必然保留。

移除宿主同时移除其后代；结构工具在宿主外插入的兄弟节点或 wrapper 仍归原结构作用域，不自动加入宿主的 if 范围。本轮不建立跨节点范围追踪或同步。

## 创建与清理

无 if 时 Dode 直接创建并绑定元素；存在 if 时首次显示才初始化一次，绑定归调用 Dode 的存活作用域，不归条件 DOM 输出的临时计算。
首次创建在该作用域下不跟踪旁读，因此 domRef 初始化中的读取不成为条件输出的依赖。父组件、父条件分支或整个渲染根退出时，原生作用域统一释放资源。

声明形状决定字段是否参与，不根据当前值或真值判断。未声明字段不建立对应解析与绑定；已声明 Source 当前为 undefined 时，仍保留其动态消费。
Dode 在初始化时确定绑定字段，在元素首次显示时依次接入实际声明的 id、class、style、on、htmlProps、domRef、children，包括继承声明及上层真实根声明。读取时只访问各来源实际声明的字段。
Kit 样式配置只有实例声明 styleConfig 时才投射根 style；配置定义本身不制造实例声明。Controller 可以干预实例已声明的字段值。

初始化顺序为：创建裸元素 → id → class → style → on → htmlProps → domRef → children。
domRef 取得已提交初始字段的真实元素；mount 后可以观察已插入的子节点。
domRef 首次创建时调用，显隐不重复接入；已声明 domRef 的回调被替换、清空或所属作用域退出时，执行原回调返回的清理。
`domProxy` 消费者在首次节点就绪后接入资源，按各自所属作用域清理；操作晚于清理的时序缺口见 [Task 与 result Plan](../../../../fnkit/docs/plans/261108_Task与Result执行.md)。

children 在 Dode 插入 DOM 前惰性读取。Piv 可以直接接收 JSX、bigint、symbol 或其 Source；一组子内容也可以混合 Source 与 JSX 节点。Dode 在同一处读取来源，将 bigint 和 symbol 转为文本，并保留已有 JSX 节点。例如 `<Piv>{props.caption}<Icon shape={settings} /></Piv>` 会随说明来源更新。
整体可替换的 children Source 保持响应式更新，清空它的值会撤下已经插入的子内容。
input、textarea、img、iframe 沿现有模板不插入 children。

字段和监听资源随所属存活作用域释放，if 隐藏不会触发退出清理。Dode 自动替换或卸载监听时，通过 `reportError` 报告清理异常，并继续释放其他声明的资源。`once` 在首次事件结束时清理注册资源，即使事件回调抛错也会执行清理。
style/HTML 按字段 key 保留作用域，同 key 换来源由原生 Effect 清理后提交新值，字段退出恢复绑定前的 DOM。
事件按原始声明身份保留作用域，其他能力变化不会重置未变化监听的 once 状态，也不会提前触发其 local/global cleanup。

同步嵌套派发时，最近开始的一轮保留其局部清理，外层在回调返回时执行自己的局部清理。首次取消决定跳过哪些清理。取消选项中对尚未返回的局部清理的跳过请求，只作用于发起取消的那一轮。

## 拖放能力

在组件内构建 draggable、droppable 或 dragAndDrop，通过 `use` 提交能力。同一实例需要启停已接入的能力时，调用该能力 Controller 的 `enable()` 或 `disable()`。

## 代码落点

- [Component.tsx](Component.tsx)：公开契约组合、声明来源与插件展开入口。
- [Dode.tsx](Dode.tsx)：as/if 与底层 DOM 属性契约、条件执行、创建和按字段声明接入绑定。
- [label.ts](label.ts)：Piv 与结构查看共用的实例名称列表解释。
- [domMap.tsx](domMap.tsx)：受支持 tag 的裸 JSX 工厂。
- [mergePivProps.ts](plugin/mergePivProps.ts)：创建前插件展开、结构解析与来源合并。
- [domRef.ts](domRef.ts)：按声明身份接入 domRef 并登记清理。
- [className.ts](className.ts)、[style-binding.ts](style-binding.ts)、[html-props.ts](html-props.ts) 与 [event-declarations.ts](on/event-declarations.ts)：各底层声明的专用消费者。

领域测试验证 DOM、事件、Source 换源、分支和卸载行为，不以 owner API 调用次数或文件位置代替行为验收。
