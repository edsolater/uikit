# 文件职责

本文件是 UIKit 当前架构的总入口，说明现役领域、领域边界和真实运行链。领域内部的文件职责由对应领域文档继续展开；未来迁移方案写入 Plan，不用尚未完成的目标替代当前事实。

# Foundation 与框架的边界

Foundation 将 Solid 的渲染、响应式计算、作用域和类型接入为 UIKit 能力。`src/foundation/` 之外的逻辑与业务代码（含示例）统一从 Foundation 导入，直接 import 或 export `solid-js`、`@solidjs/web` 及其子路径均不允许，类型导入也遵守同一边界。

公开状态、渲染和生命周期能力经 `@/foundation` 取得。基础设施确需原生计算、owner 与 untrack 时，从 `@/foundation` 取得。测试可按验证需要直接引用 Solid，测试不受业务导入边界限制。第三方 JSX 类型补充同样归 Foundation。JSX 编译选项与产物运行时依赖由构建桥接负责，编译器自动生成的模块引用不代表上层源码取得直接接入权限。详细契约见 [Foundation SPEC](src/foundation/SPEC.md)。

# 当前系统组成

`src/style-system` 接管组件样式及其材料，组件改造参照 Button；`reset.css` 只重置浏览器默认行为，`uikit-root.css` 只汇总应用基础 CSS，根尺寸与主题归 `UIKitRoot/styles.ts`。本仓库由 UIKitRoot 静态导入 `src/css/uikit-root.css`，统一提供根上下文、样式接入与默认主题；业务 App 组合页面，挂载入口只负责 render。Kit 组件样式必须通过自身 `styles.ts` 接入 Style System，不能因首屏加载而改用组件 CSS；具体边界见[样式文件写法](docs/style/样式文件写法.md)。当前运行链见 [Style System 架构](src/style-system/architecture.md)。

组件样式文件的配置、命名、注释与组装约定见 [样式文件写法](docs/style/样式文件写法.md)。

Style System 的样式名称、语义主体与 CSS 实现位置见 [Style System 命名](src/style-system/docs/样式系统命名.md)。

- `src/components/Piv`：基础 DOM 原子。对外 Piv 管理元素身份、显示、声明来源及公共拖放能力；内部 Dode 定义和处理 id、class、style、HTML props、事件、domRef 与 children。两者共用一个真实宿主。Piv 的 `wrapOutside` 在首次创建时包裹宿主，外层随宿主一起显隐。`link` 据此在组件外提供锚点，保留原组件的宿主与引用；职责与生命周期见 [Piv README](src/components/Piv/README.md)。
- `src/components/kits`：可供组合的界面构件，包括基础承载与完整用途组件。Popover 与 Tooltip 的浮层能力归 plugins，旧 `kits/Popover` 的 Surface／显隐生产设施已退出；物理残留清理状态见[本轮实施详情](agents/运行方案/261106_Popover与Tooltip能力重构_实施详情.md#旧设施退出与清理受阻)。组件在各自目录内维护主体、样式、测试与 Example；语义层级区分组织承载能力、独立信息体与常用信息聚合模式，具体契约见 [组件职责与样式归属](docs/guide/组件职责与样式归属.md#零级零点五级一级与二级组件)。Card 与 Board 共享承载实现，以不同名称表达独立信息体和底层承载角色；MessageBoard 使用 Board，公共库不提供 Form。
- [Table 领域架构](src/components/kits/Table/Architecture.md) 说明二维表格的坐标、布局、虚拟滚动与交互。[Database](src/components/kits/Database/README.md) 组织记录、标题和视图，将表格内容按坐标交给 Table，将原始记录交给 [Json](src/components/kits/Json/README.md)。[StableCell](src/components/kits/StableCell/README.md) 提供单元格测量与尺寸记忆。
- `src/components/plugins` 提供可挂接到 `Piv` 的交互和结构能力。组件逻辑和插件内部统一通过 `configPlugin` 配置，只有在 JSX 的 `use` 属性中才直接调用插件。每次配置只构建一次。单个插件返回 `{ plugin, controller }`，组合插件返回 `{ plugins, controller }`，各角色通过 `plugins.role` 交给节点。拖放组合能力、draggable、droppable 及其示例归 `plugins/kits/dragAndDrop`。浮层的显隐、定位、触发关联和焦点交接归 `plugins/kits/Popover`。
- [键盘插件](src/components/plugins/kits/keyboard/keyboard.ts) 提供两种入口。`shortcut({ key, action })` 绑定单个操作，`keyboard({ shortcuts })` 配置一组按键。两者共用宿主自身聚焦时的按键匹配和事件处理。`formatShortcut` 与绑定共用键名解析。
- [Menu 组件](src/components/kits/Menu/Architecture.md) 是 Button、Card、布局组件和 `menu` 插件的典型组合。每层按动作树推导连续分组和图标列，用 [formatShortcut](src/components/plugins/kits/keyboard/keyboard.ts) 显示叶项按键，绑定由业务宿主负责。组件将按钮、每层正文和操作行接入 `menu`，按插件返回的标识执行当前动作。业务可分别定制按钮、卡片和行内容。
- [menu 插件](src/components/plugins/kits/menu/Architecture.md) 也可直接接入页面已有节点，让多个按钮共用一份动作菜单。每层用 `navigation` 的控制器管理当前位置，单独用 `keyboard` 绑定该层的键位。点击和键盘共用动作判断。子菜单以父项为锚点，由 `popover` 打开，返回时父层仍保留原位置。
- [Flow 排版插件](src/components/plugins/kits/flow/Architecture.md) 组织单一区域中的原有内容宿主，提供拖动分组、拆分和尺寸调整。
- `src/components/tools`：服务构件定义、控制与检查的工具。`tools/kit` 收纳 [Kit 定义与设计](src/components/tools/kit/docs/reference--Kit设计.md)、上下文及实例能力，领域外从 `tools/kit/index.ts` 取得能力。`tools/propsDeclaration` 由 Kit 和 Piv 共用，组织 shadowProps、use 与逐层消费；各构件直接交接消费视图，字段身份与业务值由当前层显式路由。`tools/kit/ComponentIdentityMarker` 为 Kit 构件及使用方组合提供透明边界、用途说明和手动结构查看，不改变原主体或自动挂载开关。
- `src/foundation`：基础状态、Effect、Context 契约及 Solid 运行时接入。它拥有 UIKit 对框架的唯一导入边界，向其余领域提供项目自己的能力契约。状态工具 `state` 的实现位于 [createState/tools/](src/foundation/createState/tools/)，行为契约见 [State 规范](src/foundation/createState/SPEC.md)。允许直接引用 Solid 的实现边界见 [Foundation SPEC](src/foundation/SPEC.md)。
- `src/capabilities`：按领域组织可供组件直接使用的能力，包括值匹配、快照和浏览器协作。领域入口和内部阅读路线见 [Capabilities SPEC](src/capabilities/SPEC.md)。
- `src/color-system`：颜色信息与 JS 数值计算。材料先经过层级变换，再应用环境得到最终颜色；不依赖 JSS 或生成 CSS。
- `src/style-system` 提供规则、值组合与 Token。`token()` 创建可调用的样式控制点并登记名称。`state` 和 `atom()` 在构造时按键找回 Token，生成普通 `JSSValue`。`rules()` 收集属性及 [Mixin](docs/style/Mixin设计.md#mixin-能力索引) 提供的声明，编译器按依赖输出 CSS，浏览器在表达式所在位置选择值。CSSRoot 持有源账本并提交生成的 CSS。[Style System 架构](src/style-system/architecture.md)
- `src/css`：浏览器默认行为重置及 CSS 入口；主题组件、各组件与功能类由各自样式通过 Style System 登记，当前结构见 [CSS 架构](docs/style/CSS架构.md)。
- `src/app/example-dashboard`：本地 Example 浏览与浏览器验收入口，不是正式业务应用。
- `src/types`：没有单一源码主体可归属的浏览器与 JSX 全局类型补丁。
- `src/index.ts`：包根发布入口，只汇总现役公开能力和当前基础 CSS 入口。

# Capabilities 的领域与适配

IndexedDB 的存储能力归 [IndexedDB](src/capabilities/browser/indexedDB/store.ts)。核心只依赖浏览器与 JavaScript，负责异步按键读写，连接、事务和原生键范围均在内部处理。如果某个调用方需要把存储接入 Solid 状态或作用域，适配 Hook 与核心放在同一领域，由适配层依赖核心。调用其他 Hook 的入口也属于适配层，因为它承接了被调用 Hook 的框架约束。

[Stat](src/components/kits/Stat/Component.tsx) 负责测量与保留组件高度。启用高度记忆时，Stat 用稳定位置键和当前宽度选择记录，协调异步读写与本次测量，并直接调用 IndexedDB 工具。调用方通过组件 Props 表达位置和内容是否就绪。

# 公开入口

- `@edsolater/uikit` 从 `src/index.ts` 公开 components、foundation 和 capabilities；`@edsolater/uikit/style-system` 独立公开完整样式 API 与类型。Mixin 直接使用效果名称，样式入口的 `clickable` 与包根组件插件分别导入。包根通过 UIKitRoot 的静态依赖接入基础 CSS，低层仍可显式导入公开的 `css/uikit-root.css`。
- `src/components/index.ts`、`src/foundation/index.ts`、`src/capabilities/index.ts` 与 `src/style-system/index.ts` 聚合所属领域的本地模块；具体实现负责公开能力与内部机制的边界。
- `src/components/index.ts` 公开 `configPlugin`、`flowArea`、`flow` 及区域、分组、成员和分隔线的类型。
- `src/components/index.ts` 导出 `Menu`、`MenuProps` 和 `MenuItem`，在 `/examples/menu-component` 对照[默认和定制菜单](src/components/kits/Menu/examples/actions.tsx)。同一出口提供 `formatShortcut`、`menu`、`MenuOptions` 和 `MenuController`，在 `/examples/menu` 查看[多入口插件示例](src/components/plugins/kits/menu/examples/shared-actions.tsx)。
- Example、测试和 spec 是相邻主体的验证或说明文件，不进入包发布入口。

# 运行链

## 组件渲染

函数形式的 `use` 由 `tools/propsDeclaration/plugins.ts` 按位置展开。数组与函数可递归组合。首次遇到配置函数才创建共享的 FNKit Promise 代理。Kit 重连补充来源时复用本实例的配置，代理在同步收集结束后取得 `createKitProps` 交给 `markUsedOnRead` 的非消费视图。直接 Piv 由 `readTerminalProps` 在借读期间关闭上游认领。Foundation 的 State 持续跟踪字段，替换配置或卸载宿主时释放相应作用域。

`shortcut` 和 `keyboard` 都通过同一层 `use` 接入内部键盘插件。Props 声明在首次收集时固定每个位置的字段，两个入口保持相同的声明结构，交换位置后仍能读到各自的监听。插件名称按既有规则去重。每个实例保存自己的按键表和可选的临时方案栈。普通函数直接绑定，动态来源就绪后才登记当前函数，等待或清空时撤销。只更新动作值时沿用原监听。

同一 `use` 数组中的键盘插件按展开顺序处理宿主自身的按键。[Piv 合并事件声明](src/components/Piv/plugin/mergePivProps.ts)时，键盘插件的 `on` 访问器返回新声明，复用原来的 `keydown` 回调。[Dode](src/components/Piv/Dode.tsx) 按声明身份清理和挂接监听。这样替换首项时，保留的后项也按当前顺序重新挂接。普通监听继续按自身声明身份保留，与键盘插件的相对顺序可能随重新挂接而变化。

没有可用动作或同步返回 `false` 时，后续插件可以继续尝试尚未取消的事件。首个处理成功的动作取消默认行为，后续键盘插件跳过已取消事件。卸载时 Dode 解除监听，配置作用域释放动作订阅。详见[同一个键有多个动作时](docs/reference/Plugin.md#同一个键有多个动作时)。

```txt
调用方
  -> kit 组件
    -> ComponentIdentityMarker 记录透明边界，保留原主体
      -> Piv 管理声明与 plugins
        -> 内部 Dode 创建并绑定真实元素
          -> Foundation 的运行时接入
            -> SolidJS
              -> DOM
```

Kit 与 Piv 共用 `tools/propsDeclaration`，在各自消费前组织直接声明、shadowProps 与 use 中已构建 Plugin 的声明。组件核心直接取得 Kit 处理后的 Props；本层读取认领字段，自动交接只提供尚未被认领的声明，已消费值由组件显式重新提供。原始数据共享，消费权属于本次传递链；下层遵守消费协议，不通过原对象枚举或展开恢复声明。Piv 保留节点字段的解释与合并，Dode 读取结果并执行 DOM 绑定。能力 core 在组件内配置调用时运行一次，返回完整 Controller 并收集声明；`use` 逐项接入声明，不重跑 core，也不让下层重复展开上层已接入的条目；节点接入与清理由 `domRef` 承担。首次渲染收齐各来源提供的字段。Kit 为层间交接记录消费身份，终端 Piv 只消费已交付的字段；Dode 为实际声明的原生字段安装绑定。规则与示例见[实例创建时固定字段](docs/guide/组件Props与Controller状态.md#实例创建时固定字段)。组件可以使用 hooks、构件工具和 Style System；渲染基础设施与插件运行机制不依赖具体用途组件；tooltip 等具体插件可消费共享浮层。

## 组件命令

[runCommand](src/components/tools/kit/command.ts) 从 Kit 经 components、src/index.ts 导出。FNKit task 同步交付 TaskResult。调用者传入点分地址和可选参数列表或 { args }。任务按段读取 [Kit 实例上下文](src/components/tools/kit/kitContext.tsx)，保留当前方法的接收者并返回业务结果。异常通过任务拒绝传递。

[UIKitRoot](src/components/kits/UIKitRoot/Component.tsx) 的 contextRoot 在子内容创建前占用唯一应用根，重复挂载报错，卸载后释放。kit.ts 把定义名、输入和现有 Controller 交给 provideKitInstanceContext。普通实例在父级登记并在清理时退出。[For、Show](src/foundation/flow.ts) 在创建分支时保留组合位置，Kit 实例记录该位置。寻址使用索引时按组合位置和列表当前下标排序。Loop 复用 For。现有 getControllers 批量范围不变。

寻址只观测当前 Component Tree。先匹配 Controller 自有成员，再逐层向下寻找最近一层的组件。定义名与 name 别名区分大小写，重名用零基下标，#id 在应用内唯一定位。不会创建额外命令树，也不查 DOM。组件与 Plugin 通过 addController 分次交付业务方法。外部 on 先登记，后来者覆盖，撤回后恢复。输入控件复用聚焦和编辑能力，数值步进与提交沿用 NumberInput 的校验。菜单的选择归菜单，独立 menu 插件把选择与关闭交给正文宿主。Popover 的触发端按配置交付打开或切换操作，正文交付关闭操作。

[ExampleDashboard](src/app/example-dashboard/pages/ExampleDashboard.tsx) 将 navigate 交给 Controller，与链接共用站内历史更新。浏览器验收从包入口调用命令，依据每页具体行为检查结果。

## 组件定位框

kit在定义处以ComponentIdentityMarker声明静态身份与componentDescription职责说明，使用处通过PivProps.label表达实例业务名称。Marker只选一份标注：非空label优先，否则使用componentDescription；两者均空时默认不画自身框，不用组件名补位，也不阻止有说明的子组件。显示回退不改写实例label，Piv仍只将label转换为真实根元素的低优先级aria-label。label沿声明来源合并，支持整体及列表项Source，非空文字以空格连接。创建时提供的 label 即使当前值为 undefined 仍是已声明字段，可由 Controller 更新。Marker用Comment界定真实节点范围，在存活集合登记并在卸载时释放，不增加布局元素；Piv及内部实现不登记。用途协议与跨项目接入见[组件定位框](docs/guide/组件结构查看.md)。

App手动放入ComponentIdentityMarkerStructureViewTrigger，作为ComponentIdentityMarker结构查看模式的激活器。它拥有初始关闭的本地状态；开启才挂载内部Overlay。Overlay逐帧测量真实边界及激活器范围，通过Piv为每个实际矩形创建全尺寸显示宿主：负一级伪元素承载白色半透明和背景模糊，自身名称按父到子顺序绘制，Canvas仅在上层描边。同完整矩形的名称分行，多区域组件仅在首矩形标名；所有名称受所属框宽高约束。遮罩与描边共用本帧激活器范围保留透明洞，关闭即释放显示层与帧循环，不重建原组件或清空状态。激活器与内部覆盖层各自拥有同名.style.ts；Button Example是现有Dev中的消费点，Dashboard导航与App启动方式不变。

共同descriptionDisplay由Marker处理，显式值优先：false隐藏自身与后代范围；true允许显示自身范围，即使没有文字也不编造标注；未指定时仅有有效标注的范围显示，无说明返回undefined而不隐藏后代。Kit不再提供标注格式或默认显示配置。仅在Overlay挂载的受管消费中读取Source，帧循环不直接读取异步Source。false元素根及原生浮层根通过专属模式属性保持opacity为0；裸文字根以透明色Highlight保留原节点，Comment范围同时排除后代定位框。Overlay负责同步与清理，不另建开关、组件树或项目私有隐藏逻辑；普通样式及其Source持续更新，不用旧opacity快照覆盖。

内容表述包含 Heading、Description、Text 和 Divider，也可组合图片和小组件。每个内容块最多拥有一个 Heading，独立子块有各自的标题归属。Content 在自己的 Kit 实例上登记标题层级。[层级查询](src/components/tools/kit/nestingLevel.ts)沿祖先链查找最近的 Content。Section、Article 复用 Content，Flex 与 Grid 只组织排版。Main 以原生 main 开启一级，Page 用 Main 作为单一根。Heading 默认读取最近 Content 的标题层级，也可显式指定 1～6，解析结果决定默认的 h1～h6，显式 as 优先。未指定 id 时，Heading 观察最终 DOM 文本并同步为导航定位 ID，观察器随原生节点退出释放。Title 与 Heading 共用定义。Heading 的 `description` 接收 Piv children 类型，由 Description 承担自身外观和外边距，标题单元裁剪边缘外边距。Divider 以原生 hr 表达同一块内的内容分割。Text 默认使用 p 承载段落，`inline` 与 `strong` 分别选择 span 与 strong。

Text 与 Heading 的 `styles.ts` 感知既有 Overlay 的原生开启状态，只隐藏文字显示并保留排版、身份和 Source 更新。关闭或卸载 FAB 即恢复最新内容。Marker 和统一 Overlay 负责定位框与标注。

## Flow 排版区域

容器通过 `use` 接入 `flowArea`，内容宿主通过 `flow` 在挂载后向最近的区域登记。区域通过 `draggable` 和 `droppable` 的共享核心处理内容拖放，用 Piv 创建网格分区，分隔热区通过 `dragGesture` 调整尺寸，由外层模板选择组内控件、内容插槽和分隔线组件。内容沿用原宿主及其外观。宿主卸载时撤销登记，区域卸载时释放布局。详见 [Flow 使用方法](src/components/plugins/kits/flow/README.md)。

## Popover 控制与接入

`src/components/plugins/kits/Popover` 提供组合能力 `popover`。组合工具统一汇集 `{ plugins, controller }`；Popover 直接声明 trigger／body core，并通过工具第二参数的 controller 回调补充本领域快捷引用。`plugins` 的 trigger／body 是原始能力结果，分别交给实际 Button／Card 等宿主，`controller` 提供两端完整 Controller 与常用显隐方法的直接引用。内部身份关联本组两端，打开状态以原生 toggle 为事实来源；默认打开、原生事件和焦点操作属于这项功能，不通过旧 Popover 组件 ref 或 `Controller.props` 接入。

同一正文可以关联多个入口。[Popover](src/components/plugins/kits/Popover/popover.ts) 按本次打开来源定位，只把实际触发端标为展开。初始焦点由正文配置决定，关闭时由 Popover 调用[焦点恢复模块](src/components/plugins/kits/Popover/focusRestoration.ts)判断是否补回目标。打开子菜单时，触发端是父项，恢复目标是父菜单正文。焦点已移到其他控件时保留新去向。

`popover.style.ts` 只提供锚定、定位、翻向、间距和锚点可见性等功能规则；Card 的 `styles.ts` 或业务样式模块 负责内容布局和绘制。Plugin 不生成背板、箭头或内容容器，也没有额外 ComponentIdentityMarker；组件结构查看展示实际 Button／Card 的身份与边界。

`configPlugin(tooltip, { content, $anchorPosition, $anchorGap })` 是一元自身能力，内部一次构建 `popover` 和单个 Piv 正文；触发端以 `triggerAction:false` 保留锚定但关闭按钮关联及 dialog／expanded 语义，正文以 `autoFocus:false` 避免提示夺取焦点。Popover 统一原生显隐、状态和功能定位，Tooltip 自己负责描述关联、阅读交互及同一正文的暗色材料。旧 Surface、VisibilityController、Geometry／Paint 及其目录内的生产设施不再参与运行链。

tooltip 插件继续负责简短辅助信息的悬停／焦点／Escape、延迟关闭与描述关联。`kits/Help` 声明即呈现独立帮助入口，通过自己的 tooltip 属性使用同一插件；Label 判断 tooltip 非空时才在标题末尾组合 Help，tooltipTrigger 传给 Help.trigger 替换问号内的显示内容。字符串、数字0、组件与JSX模板持续更新，空值或空字符串关闭并移除附属浮层、清理计时，再次有内容时接回同一正文，不重建能力或换源代理。

## kit 组件控制与样式

### 声明与组件创建

公开 Kit 组件先声明 Props 与 Controller，由 `kit()` 根据这些输入推导完整组件类型。`KitProps<{ $styleConfig: Config; controller: Controller; domTag: Tag }>` 聚合 Piv、结构查看显示选择、样式输入与组件 ref；固定语义根按职责收窄或移除字段。Kit 对业务字段和公共字段统一交付 Source。转交时保留来源，取值时由消费者选择 `val` 或 `untrack(() => val(...))`。

KitProps、KitController 和 KitOptions 以具名配置表达所整合的信息，各字段职责在使用处直接可见。KitProps 的配置字段及整份配置可省略；样式配置默认为无具体字段，controller 默认为通用输入控制形状，domTag 默认为 div。Database 的 Row/ColumnKey、元素变换工具及插件配置仍沿自身契约表达，见[信息整合类泛型的设计准则](docs/guide/信息整合类泛型的设计准则.md)。

组件作者在 `KitProps` 的 `props` 中写业务完成值。Kit 只给顶层字段加上 `Source`，按定义保留消费时的必填性。调用签名使用 `Partial<XxxProps>`，所有输入均可省略，已提供的值仍须符合声明。节点累加字段的 Controller State 只持本层直接贡献，最终只读来源沿同一声明图与补充贡献合并。Field 的有效身份由 `FieldController.id` 提供，实际控件领取身份后继续直接交接其余 Props。

Piv 将字段匹配、原始参与者选择和完成值累加作为一份 `pivPropAccumulation` 策略交给声明工具。Kit 通过 `createKitProps(rawProps, options)` 一次取得核心 `props`、字段查询函数 `getPropState` 和结构查看字段 `markerProps`。`createKitProps.ts` 负责补充输入展开、样式归一与按读记录字段使用权。Variant 缺省分组和候选省略由一份规则共同生成。实例准备先连接补充声明，再取得核心消费视图。内部 `createPropsController.ts` 分离本层写入目标与合并后的消费来源，惰性累加来源由声明工具构建并由字段记录缓存。

每个 Kit 组件通过目录下的 `index.ts` 公开组件与相关能力。`props.ts` 聚合 Props、Controller 声明及候选事实，`styles.ts` 聚合 StyleConfig 类型、箭头解释函数、Token 与规则，`Component.tsx` 负责装配、渲染和实际业务能力。独立映射配置放在 `mapping.ts`，示例入口限于本地开发。`components/tools/kit/kit.ts` 中 KitOptions 与 kit 属于同一组件定义与创建板块。普通定义用 `kit<Props>`。业务泛型由 render 传递。

`kit(options, render)` 固定身份、定义职责 `componentDescription`、函数式子内容的调用权及可选样式解释。Kit 根据输入契约推导核心 props 和 Context 的类型。name 与 Marker 共用组件身份，addController 接收已声明业务成员，onCleanup 绑定当前实例 owner；这些能力不依赖祖先 KitContext 或 App 根。

### 输入控制与实例生命周期

Kit 在 `src/components/tools/kit/controllerMembers.ts` 组织实例成员。外部 on 与 onXxx 占据最早位置，后续登记按时间覆盖。插件配置在 `createInactivePlugin.ts` 记录显式贡献，`shadowProps.ts` 按现有 use 位置交付读取器，Kit 随位置替换撤回。Plugin 返回值只交给配置者。根元素通过 ElementDeclarationsContext 交给声明者，Dode 继续负责原生监听，不扫描后代。

每个实例默认通过 Kit Context 提供普通 Controller 对象。`ref`、通用函数式 `children` 与 `useController(Component)` 交付同一个对象，`props(key)` 按字段取得控制视图。Kit 业务输入默认按来源交付。Controller 取得当前实例的稳定字段对象，写入时转交当前来源的 State，普通来源首次写入时启用本地队列。消费视图另行处理补充声明。见[按需包装来源的 state()](src/foundation/createState/tools/state.ts)与[可调用 State](src/components/tools/kit/docs/回调作为Source.md)。创建时提供 `ref` 或通用函数式 `children` 的实例进入对应组件的实例集合。Kit 按组件函数身份关联集合，公开工具 `getControllers(Component)` 返回同一份实时访问器。清空 `ref` 后实例仍在集合中，卸载时退出。完整契约见[组件 Props 与 Controller 状态](docs/guide/组件Props与Controller状态.md)。

业务核心提供自身能力后，kit 组合通用 `.props(key)`、登记并交付 Controller；没有业务成员时无需公开空对象。Button 状态解析器直接连接输入来源，Input 有效性能力沿原规则产生最终 invalid 状态。Button、Board、Card 通过 variantGroups 复用候选声明，由 kit 统一连接缺省分组与候选省略。

Board、Loop、Database、Tabs 和 Value 保留泛型调用与精确实例 `ref`。按泛型组件定义查询集合或祖先实例时，Kit 提供基础 Controller 类型。Loop.children 是只由 Props 提供的条目工厂。Field 使用 Kit 的通用函数式子内容。Card 复用 Board 的字段与承载渲染行为，两者各有 Marker 和实例集合。Content 与 Card 组合时也各自保留实例，见[组件嵌套](docs/guide/组件嵌套.md)。

### 根声明、样式与组件身份

kit 的透明 ComponentIdentityMarker 建立身份与用途边界，`Piv/elementDeclarations.ts` 承接同根组合的实例样式与原生属性声明。组件把公共节点输入沿 shadowProps 交给真实根。Piv/Dode 消费后在子内容边界终止传递。Piv、Dode、ComponentIdentityMarker、StructureViewOverlay 与定位开关属于基础设施。

样式编译通过 `onScan(context, ast)` 向内容交付本次访问的声明地址与通用 AST。相对自身和父元素的长度单位由 `src/style-system/pieces/tokens/custom-unit/element-size/` 定义，随样式提交建立观察，直接向消费元素写入 CSS 变量。Piv 沿用原有样式绑定。详见[元素尺寸自定义单位](src/style-system/architecture.md#元素尺寸自定义单位)。

Kit 根据用途选择语义根，或通过已有承载组件取得真实根。Piv/Dode 创建元素，Kit 提供组件的透明 Marker。Panel 直接用 Piv 渲染原生 `aside`，只登记 Panel 身份，保留区域名称，不参与标题层级计算。Content 通过 `flow-root` 与 `margin-trim: block` 裁掉内容块首尾外边距，行内间距与换行沿用自然文档流。Panel 用 `flow-root` 保留子项自身的外边距。Card 经 `renderBoard` 复用 Board 材质，自身的块排版保留内容外边距。Heading 的标题单元按自动推导或显式指定的层级设置块方向外边距。[Panel 实现](src/components/kits/Panel/Component.tsx) · [Panel 样式](src/components/kits/Panel/styles.ts) · [Content 样式](src/components/kits/Content/styles.ts) · [Card 样式](src/components/kits/Card/styles.ts) · [Heading 样式](src/components/kits/Heading/styles.ts)

各 Kit 组件在自己的 `styles.ts` 中用 [space](src/style-system/pieces/mixins/base/space.ts) 选择与上下文的距离。Button 用 `space` 提供半倍外距，`plain` 通过 `revert-rule` 恢复页面原有间距。`isInFlowItem` 限制块方向的外距。Page 的显式 `marginInline` 在定位后仍然生效。

Flex 和 Grid 都通过 Container 渲染根节点。`styles.ts` 用 `inFlowItem` 把外边距重置限定在正常参与当前布局的直系子项，定位、全屏、对话框和浮层保留自己的边距。Flex 和 Grid 各自在样式文件定义默认及实例 `gap`。[Container 样式](src/components/kits/Container/styles.ts) · [Flex 样式](src/components/kits/Flex/styles.ts) · [Grid 样式](src/components/kits/Grid/styles.ts)

StyleConfig 独立声明配置值域，解释函数仅接受该契约校验。KitComponent 的公开调用类型复用该契约中的 `$direction` 等同名样式属性；Table 的样式快捷属性复用相同类型规则，组件内部 Props、字段协议与 Controller 不新增别名字段。

kit 在输入控制前调用独立的 `components/tools/parseStyleConfigProps.ts`，所有组件统一使用 `$styleConfig`，Parser 按同名美元字段聚合，不再去掉前缀；显式 `$styleConfig` 的同名字段优先，包括值为 undefined 的字段。

配置与解释字段统一使用美元前缀，通常直接写组件属性。Flex 使用 `$direction` 表达顺序排列，Grid 用 `$columns` 等字段定义网格。两者都以 `$gap` 设置子项间距，以 `$rowRule` 和 `$columnRule` 绘制原生间隙线。整组来源或显式覆盖时使用 `$styleConfig`，其中字段与直接属性同名。Parser 排除容器自身；Kit 与绑定层固定使用唯一入口，不保留字段名参数或双协议分支。

Parser 在消费时聚合已声明的样式快捷字段与显式配置，普通属性沿原来源读取。

新聚合配置以非枚举元信息保留每个有效字段的来源与同来源输入顺序，不改写原配置。绑定层在原 Token 收集作用域中委托独立解释工具，实际效果函数仍只接收最终字段值。

`components/tools/styleConfigShortcuts.ts` 的 `interpretStyleConfig` 直接解释平铺定义：函数是实际效果，布尔快捷使用一层目标对象。Flex 在自身样式文件写 `$row: { $direction: 'row' }`、`$col: { $direction: 'column' }`，`$direction` 保留原函数效果。工具为每个目标先选唯一值，再按原函数定义顺序调用一次，不生成第二份 handler 表。显式配置来源高于直接输入；同来源实际字段优先，快捷之间按输入出现顺序后者优先。显式实际字段 undefined 清空该组，Controller 写入的普通对象按当前对象自身顺序作为一层来源消费。

整体与字段 Source 在消费时读取，Controller 通过 `props('$styleConfig')` 取得 State 并干预最终配置，写入清空不会再补回入口别名。

kit 在当前组件实例的同步作用域调用解释函数。`Token.set` 按变量收集字符串、数字、清除值或样式材料，材料由实例作用域解析为 CSS 标量。Piv 应用本次覆盖，在配置变化或卸载时清理，其他实例继续使用各自的值。无配置时直接采用默认效果，无配置字段的组件不创建空解释对象。Flex 的方向与排列差异、Grid 的列结构均归 `styles.ts`，底层原生 style 由 Piv 提供。

Text 的纯文字及标签选择、Heading 的标题层级与定位 ID、Label 的字段关联和 Help 组合由各自组件维护。Kit 组件样式归各自的 `styles.ts`，父组件不接管子组件外观。Popover 等 Plugin 通过能力结果的 controller 使用，实际 Button/Card 继续拥有组件 Controller、Marker 与样式。

拖放在真实 DOM 绑定时创建同步 Pointer 会话和接收目标登记，指针默认行为、捕获及材料交付保持在原事件事务内；节点绑定退出时取消或注销。Top Layer 同样通过 domRef 接入节点，挂载后提升并随绑定退出恢复，不通过异步操作代理延后真实事件。

FNKit 的 [createPathCollector](../fnkit/src/structure-path-collector.ts) 单独负责无限路径收集及读取、调用委托，不保存业务节点数据。[createVirtualBatchAccessor](../fnkit/src/collection-virtual-batch-accessor.ts) 直接接收 Iterable 集合，消费路径并通过 getByPath 读取成员，负责数组接口、所属对象的 this 及固定调用结果。UIKit 从 `@edsolater/fnkit` 公开入口导入，注册器直接传入当前 Controller 的 Set；不维护临时副本或 getter 适配。

批量访问器以函数为 target、Array.prototype 为原型；FNKit 的 isArray 识别它，原生 Array.isArray 仍为 false。数组固有成员与数字索引优先，map 等直接绑定本次映射快照，保留原生参数和返回值，不增加数组结果包装。只有成员路径及成员方法的调用结果继续保持批量访问能力。数组操作不改变注册集合。

```txt
导入 Button/styles.ts
  -> 模块顶层 rule() / rules() 登记到 CSSRoot 源账本

渲染 UIKitRoot，在读取子内容前执行 cssRoot.mount({ createHost: true })
  -> CSSRoot 将源 Rules 和提交准备回调交给 Compiler
  -> Compiler 返回 CSS 和待执行的提交动作
  -> 完整提交到已有宿主，或编译成功后创建 style#css-root
  -> 执行提交动作，交接上次挂载的资源
  -> 提供根上下文并创建子内容
```

Button 静态导入自身样式模块，模块执行时只登记配置。CSSRoot 拥有内部账本、登记句柄和文档级编译投影，UIKitRoot 在读取子内容前自动提交并按需创建宿主。Button 自身渲染不触发编译。字符串未变化时不改写节点，编译失败保留之前的成功结果，句柄修改后可以显式再次 mount。根卸载后保留共享样式，重新挂载时复用宿主。

组件从[样式入口](src/style-system/index.ts)取得 Mixin，把同一部分的效果和原生 CSS 放进一次 `rules()` 登记。[Select](src/components/kits/Select/styles.ts) 的 `optionChecked` 在选项上匹配原生 `:checked`，`paint` 用这个值选择底色。选择面板的整组声明由支持性条件和 `::picker(select)` 地址限定。详见[状态展开与变量发布](src/style-system/architecture.md#从定义到浏览器)和[实例覆盖](src/style-system/architecture.md#实例覆盖)。

Button 在最外层 Piv 的 `style` 中用 `declareTokenStyles` 按已注册的完整 Name 将 `selectedVariants` 和 `statusSources` 的字段交给对应 Token。Piv 逐项读取来源，`Button/styles.ts` 定义环境与静态样式。原有 DOM 描述和原生属性继续由解析器提供。加载结束时写 0，解除禁用覆盖时传 `undefined`，让浏览器继续判断 `:disabled`。

[Board](src/components/kits/Board/Component.tsx) 在面板根提供 `board-material` 和 `size`，分别选择背景与间距。[Input](src/components/kits/Input/Component.tsx) 在编辑节点提供校验结果 `invalid`，原生禁用和可见焦点由浏览器提供。[Grid](src/components/kits/Grid/styles.ts) 读取 `narrowScreen`，视口窄于 48rem 时默认回到单列，关闭响应布局时沿用实例的列模板。

插件同样在实际宿主提供环境。[菜单项](src/components/plugins/kits/menu/menu.ts) 按当前位置和命令可用性提供反馈。[接收区](src/components/plugins/kits/dragAndDrop/droppable/droppable.ts) 提供悬停和接收条件，后代能继承接收结果。[Popover](src/components/plugins/kits/Popover/popover.style.ts) 的间距和方向由正文提供，关闭与起始样式使用原生规则地址。

组件用 Token 发布需要独立控制的颜色和布局值。固定内容可直接声明或传给计算工具，乘法、混色的 `JSSValue` 结果可以直接交给声明，并在消费位置读取依赖。`modify` 在使用端修改同一变量，扫描产生的修改和源规则中的修改按声明顺序处理。[Token 设计](src/style-system/docs/Token设计.md)

Example 入口静态导入全部 Example，由 UIKitRoot 接入样式；缩略图 runner 也使用 UIKitRoot 承载独立场景。懒加载组件的样式必须由应用样式清单提前导入。package.json 保留 Kit 组件的 `styles.ts`、其他样式模块的 `.style.ts` 及对应 JavaScript 产物的副作用，防止静态登记被打包器删除。

## 当前静态 CSS

```txt
src/components/kits/UIKitRoot/Component.tsx
  -> src/css/uikit-root.css
    -> src/css/reset.css
```

组件和插件样式由各自通过 Style System 登记。UIKitRoot 通过 Kit 和 Piv 提供真实应用根，根尺寸和主题由自身 `styles.ts` 拥有；组件聚合入口不安装裸控件皮肤。Pieces 只提供复用材料。`src/css/uikit-root.css` 只汇总基础 CSS，由 UIKitRoot 静态引用。

## Example 浏览

```txt
src/app/example-dashboard/index.tsx
  -> App.tsx：UIKitRoot 与业务页面组合
    -> pages/ExampleDashboard.tsx
      -> /examples 索引
      -> /examples/<id> 对应的使用场景（组件场景位于自身 examples/）
```

Example Dashboard 只负责发现、导航和展示各主体旁边的 Example，不定义组件自身的业务能力。目录与截图生成共用示例登记；组件按零级、零点五级、一级和二级标识，不能通过依赖计数推算。Board 的承载角色在 MessageBoard 等消费示例中展示，不建立独立信息卡片入口。

# 领域边界

- 通用 Mixin 表达完整效果。可复用 Pieces 按描述目标和领域归属组织，Button 专属定义归 `Button/styles.ts`。
- `src/style-system` 提供 Rule 登记、Condition 寻址、`JSSValuable` 输入、`JSSValue` 对象协议、Token 定义、编译和挂载，以及可复用 Pieces 和 Theme 配方。具体组件 selector 与业务分类留在 Kit 组件的 `styles.ts` 中。
- `src/components/Piv`、插件运行机制、`src/capabilities` 和 `src/style-system` 不反向依赖具体用途 kit。tooltip 等具体插件复用 `plugins/kits/Popover` 的成对功能能力；附属正文通过 Piv 创建，提示材料在 tooltip.style.ts，不反向依赖用途 kit 或旧 Surface。
- 组件 `examples/` 内的场景、`.test.tsx`、`.browser.test.tsx` 和 `.spec.md` 是角色文件，不因拥有独立文件而成为新领域。非组件领域的示例仍沿用各自现有组织。
- `src/app/example-dashboard` 不能成为绕过组件库、直接堆叠正式业务视觉的页面层。
- `src/index.ts` 和各目录 `index.ts` 只表达公开契约，不承载 demo、测试或新的业务实现。
- `src/types` 只承载无法就近归属到单一主体的全局补丁。

# Markdown 解析与呈现

Markdown 自行解析常用 Markdown 语法，块结构与行内语法分别由 `parser.ts`、`inline-parser.ts` 负责，通过内部内容树交给 `renderer.tsx`；公开 `renderers` 接收已渲染的 `content`。默认节点由 Piv 创建，一级至四级标题复用 Heading，链接复用 Link；Markdown 表格通过 Piv 呈现原生表格标签，不经过 Database 和 Table。支持标题、段落、代码、引用、嵌套列表、任务列表、表格、强调、删除线及链接图片，支持范围不等同完整 GFM。原生 HTML 显示为文本，未知标记及未闭合的行内语法保留文字；未闭合围栏按代码读取到文档结尾。实体只解码数字实体及 amp、lt、gt、quot、apos、nbsp 六种常用名称，代码保持原样。块缩进以空格识别，代码内的制表符原样保留。地址只保留阅读所需的相对路径与协议。

# 文档边界

- 本文件记录当前可由代码验证的系统关系。
- [组件结构查看](docs/guide/组件结构查看.md)负责用途说明、透明包裹、手动开关与显示边界；具体实施和验收保存在对应Plan及Run。
- [Style System 架构](src/style-system/architecture.md) 和 [CSS 架构](docs/style/CSS架构.md) 记录各自领域的当前文件职责与内部链路。
- [JSS 样式系统历史记录](docs/plans/JSS样式系统.md) 仅保留已经退出的旧方案与验收证据，不作为当前模块、API 或实施计划。
- 通用代码、命名、注释与 CSS 规则从 [AI Rules README](../ai-rules/README.md) 进入，不复制到当前仓库架构中。
