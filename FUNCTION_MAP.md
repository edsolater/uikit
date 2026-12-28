---
name: "uikit"
description: 项目公开函数索引，按领域组织，点击函数名查看声明或项目内的转导出。
generated-by: ScriptKit
git-commit: "602b54305ca588fbea3531ce6dc208ccb5d65fa6"
draft: true
regenerate: bun run scriptkit:generate-function-map
instructions: |
  此文件由 ScriptKit 自动生成，请勿手动修改。
  搜索时自动检查 Git 提交哈希。
  如需改善搜索结果，请修改源码中的 TSDoc 首句或 @keywords。
---

# capabilities

- [createCollection](./src/capabilities/value-state/collection.ts#L8) — 预留集合状态入口。
- [createCounter](./src/capabilities/value-state/count.ts#L74) — 创建整数计数器。
- [createDomRef](./src/capabilities/createDomRef.ts#L7) — 创建原生元素引用。
- [createElementAttributeMarker](./src/capabilities/browser/element/attribute-marker/create.ts#L39) — 创建一个基于 element attribute 的 marker。
- [createIdent](./src/capabilities/value-state/ident.ts#L132) — 创建可切换的标识。
- [createMatch](./src/capabilities/value-state/matcher.ts#L129) — 来源变化时，重新判断是否满足条件。
- [createMatcher](./src/capabilities/value-state/matcher.ts#L70) — 判断当前值是否匹配。
- [createRef](./src/capabilities/createRef.ts#L24) — 创建稳定的组件引用及接收器，直接通过引用访问当前 Controller 的能力。
- [createToggle](./src/capabilities/value-state/toggle.ts#L46) — 创建开关。
- [getElementSizeMemory](./src/capabilities/sizeMemory/sizeMemory.ts#L24) — 取得作用域的共享尺寸记录；同一 identity 在当前页面复用同一个对象。
- [snapshot](./src/capabilities/snapshots.ts#L51) — 读取树形输入的当前快照。
- [useBrowserAnimationFrame](./src/capabilities/browser/window/animation-frame/hook.ts#L34) — 安排回调在指定帧执行。
- [useDocumentFocus](./src/capabilities/browser/document/focus/hook.ts#L13) — 返回当前文档是否拥有焦点，不把失焦解释为页面隐藏。
- [useDocumentTitle](./src/capabilities/browser/document/title/hook.ts#L38) — 跟随标题来源同步 document.title，并返回可读取的浏览器标题状态。
- [useDocumentVisibility](./src/capabilities/browser/document/visibility/hook.ts#L12) — 返回浏览器当前文档的可见状态，并随 visibilitychange 更新。
- [useDOMRegisterer](./src/capabilities/browser/dom/registration/hook.ts#L87) — 按 id 共用 DOM 节点。
- [useUIThemeMode](./src/capabilities/useUIThemeMode.ts#L55) — 同步页面主题，跟随系统时监听配色变化。
- [useWebMCP](./src/capabilities/browser/document/model-context/hook.ts#L35) — 在 App.tsx 中统一注册应用对 Agent 暴露的工具，随 App 作用域释放自动注销。

# components

- [absolute](./src/components/plugins/kits/position/position.ts#L77)
- [addDefaultProps](./src/components/tools/defaultProps.ts#L10) — 合并默认属性，显式 undefined 继续使用对应默认值。
- [clickable](./src/components/plugins/kits/clickable/clickable.ts#L73) — 组件声明可点击的唯一插件。
- [clickFromKeyboard](./src/components/plugins/kits/clickable/clickable.ts#L20)
- [collectPluginDeclarations](./src/components/tools/propsDeclaration/plugins.ts#L82) — 普通插件无需创建代理。
- [configPlugin](./src/components/plugins/tools/configPlugin.ts#L21) — 配置单个插件或一组角色，保留工厂的参数要求和控制器类型。
- [createEventListenerDiscriptor](./src/components/Piv/on/event-declarations.ts#L37) — 【工具函数】 创建一个完整的事件声明对象，方便用户在业务层复用
- [createExternalDropContext](./src/components/plugins/kits/dragAndDrop/droppable/dropContext.ts#L71) — 从原生拖放事件读取外部数据。
- [createInactivePlugin](./src/components/plugins/tools/createInactivePlugin.ts#L152) — 用稳定名称和业务 pluginCore 定义能力。
- [createInactivePlugins](./src/components/plugins/tools/createInactivePlugins.ts#L95) — 按角色组织单元算法，返回可在组件内调用的组合入口。
- [createInternalDropContext](./src/components/plugins/kits/dragAndDrop/droppable/dropContext.ts#L45) — 收集页面内拖动的来源和载荷。
- [createPivStructure](./src/components/Piv/plugin/structure.ts#L23) — 创建目标元素的结构插入工具，支持等待异步目标。
- [createPropsDeclaration](./src/components/tools/propsDeclaration/shadowProps.ts#L254) — 建立本层的声明读取与消费入口。
- [createStatusPropsParser](./src/components/kits/utils/parseStatusProps.tsx#L73) — 按候选状态创建解析器，交付节点属性、持续响应的状态来源和内部控制入口。
- [createTopLayerController](./src/components/plugins/kits/topLayer/topLayer.ts#L61) — 为现有元素创建一个独立的 Top Layer 控制器。
- [createVariantPropsParser](./src/components/kits/utils/parseVariantProps.tsx#L78) — 按互斥分组创建解析器，交付选中来源和用于节点的 effectResult。
- [dragAndDrop](./src/components/plugins/kits/dragAndDrop/dragAndDrop.ts#L16) — 组织拖动与接收角色，每次组合调用在内部创建共享身份。
- [draggable](./src/components/plugins/kits/dragAndDrop/draggable/draggable.ts#L116) — 在组件内配置页面内拖动能力，构建独立的状态与控制入口。
- [draggablePluginCore](./src/components/plugins/kits/dragAndDrop/draggable/draggable.ts#L47) — 配置拖动能力；首次取得节点后建立 Pointer 事务，构建作用域退出时取消并释放。
- [dragGesture](./src/components/plugins/kits/dragGesture/dragGesture.ts#L76) — 主指针移动达到阈值时开始报告拖动，短按和原生指针动作继续由节点处理。
- [droppable](./src/components/plugins/kits/dragAndDrop/droppable/droppable.ts#L168) — 在组件内配置材料接收能力，构建独立的状态与控制入口。
- [droppablePluginCore](./src/components/plugins/kits/dragAndDrop/droppable/droppable.ts#L63) — 让节点接收拖放。
- [fixed](./src/components/plugins/kits/position/position.ts#L78)
- [flow](./src/components/plugins/kits/flow/flow.ts#L18) — 将原有内容登记到最近的排版区域。
- [flowArea](./src/components/plugins/kits/flow/flowArea.ts#L27) — 将容器中的 flow 宿主交给同一个排版区域。
- [focusable](./src/components/plugins/kits/focusable/focusable.ts#L52) — 配置节点焦点能力，原生聚焦先更新状态，原生失焦业务完成后再关闭状态。
- [formatShortcut](./src/components/plugins/kits/keyboard/keyboard.ts#L140) — 显示一个组合键，沿用 keyboard 的修饰键顺序和别名规则，不注册按键。
- [getHostMembers](./src/components/plugins/tools/createInactivePlugin.ts#L45) — 接入 use 时按登记顺序读取本次配置对宿主的贡献。
- [hasPropDeclaration](./src/components/tools/propsDeclaration/shadowProps.ts#L228) — 检查外部有没有传入这个属性。
- [hoverable](./src/components/plugins/kits/hoverable/hoverable.ts#L37) — 配置节点的独立悬停状态与控制方法。
- [isPlugin](./src/components/plugins/tools/createInactivePlugin.ts#L112) — 根据既有 pluginMarker 识别 Plugin 对象。
- [keyboard](./src/components/plugins/kits/keyboard/keyboard.ts#L264) — 在宿主上处理单键和组合键，跳过输入法组合和已取消的事件。
- [link](./src/components/plugins/kits/link/link.ts#L54) — 插件保留目标组件的标签和引用，把导航交给外层锚点。
- [menu](./src/components/plugins/kits/menu/menu.ts#L132) — 让一个或多个按钮打开同一份菜单。
- [mergePivProps](./src/components/Piv/plugin/mergePivProps.ts#L94) — 直接 Piv 与 Kit 使用同一个公共声明入口，不重复展开上层已经接入的 Plugin。
- [navigation](./src/components/plugins/kits/navigation/navigation.ts#L120) — 用键盘或控制器切换列表中的当前项。
- [Piv](./src/components/Piv/Piv.tsx#L82) — 对外公开的原生组件输入。
- [readPlugin](./src/components/plugins/tools/createInactivePlugin.ts#L126) — 从 Plugin 或携带有效 plugin 的对象取出 Plugin；普通回调和无效对象被拒绝。
- [shortcut](./src/components/plugins/kits/keyboard/keyboard.ts#L300) — 为宿主上的一个操作增加键盘触发方式。
- [tabularNum](./src/components/plugins/kits/tabular-num/tabular-num.ts#L20) — 配置等宽数字能力，由 Plugin 声明对应功能类。
- [taskDOMReady](./src/components/plugins/tools/taskDOMReady.ts#L23) — 每次执行等待节点挂载，并在业务开始前提供 el。
- [toEventListenersList](./src/components/Piv/on/event-declarations.ts#L94) — 展平事件声明，去掉空项。
- [toJSX](./src/components/tools/toJSX.ts#L52) — 读取内容并转成 JSX。
- [toListenerDiscriptorPairs](./src/components/Piv/on/event-declarations.ts#L129) — 把事件声明拆成列表，暂不绑定到元素。
- [tooltip](./src/components/plugins/kits/tooltip/tooltip.tsx#L130) — 沿 Piv 实例挂载附属浮层，保留宿主原有 id 与声明优先级。
- [topLayer](./src/components/plugins/kits/topLayer/topLayer.ts#L212) — 插件构建时提供状态与控制入口，元素接入后建立提升事务。
- [typeable](./src/components/plugins/kits/typeable/typeable.ts#L60) — 配置原生文字输入能力，输入回调直接取得当前文本和类型化节点。
- [whenAttachedInDocument](./src/components/tools/whenAttachedInDocument.ts#L13) — 等元素接入文档后返回同一元素。

## Article

- [Article](./src/components/kits/Article/Component.tsx#L21) — 用原生 article 根表达独立正文，正文的阅读排版由 Content 提供。

## Board

- [Board](./src/components/kits/Board/Component.tsx#L30) — 固定定义供不同原生根使用，实例状态由 kit 各自创建。
- [boardBorder](./src/components/kits/Board/styles.ts#L39) — 面板边框，供消息面板等组件调整颜色。

## Button

- [Button](./src/components/kits/Button/Component.tsx#L56) — 呈现可执行动作，按外观和状态输入更新按钮。
- [buttonBorderColor](./src/components/kits/Button/styles.ts#L94)
- [buttonBorderWidth](./src/components/kits/Button/styles.ts#L97)
- [buttonBoundaryColor](./src/components/kits/Button/styles.ts#L88)
- [buttonBoxShadow](./src/components/kits/Button/styles.ts#L110)
- [buttonColorSource](./src/components/kits/Button/styles.ts#L66)
- [buttonContentColor](./src/components/kits/Button/styles.ts#L84)
- [buttonFontWeight](./src/components/kits/Button/styles.ts#L103)
- [buttonGap](./src/components/kits/Button/styles.ts#L105)
- [buttonMinHeight](./src/components/kits/Button/styles.ts#L104)
- [buttonOpacity](./src/components/kits/Button/styles.ts#L123)
- [buttonOpacitySource](./src/components/kits/Button/styles.ts#L120)
- [buttonPaddingBlock](./src/components/kits/Button/styles.ts#L106)
- [buttonPaddingInline](./src/components/kits/Button/styles.ts#L109)
- [buttonRadius](./src/components/kits/Button/styles.ts#L100)
- [buttonSurfaceColor](./src/components/kits/Button/styles.ts#L70)
- [buttonTextSize](./src/components/kits/Button/styles.ts#L102)

## Card

- [Card](./src/components/kits/Card/Component.tsx#L21) — 独立信息单元默认使用普通容器。

## Checkbox

- [Checkbox](./src/components/kits/Checkbox/Component.tsx#L19) — 带可点击标题的二态表单选择。

## Container

- [Container](./src/components/kits/Container/Component.tsx#L10) — 组织可用空间，供后代按容器尺寸排版。

## Content

- [Content](./src/components/kits/Content/Component.tsx#L18) — 整理同一区域内的内容，为 Article 等语义组件提供相同的排版。

## Database

- [Database](./src/components/kits/Database/Component.tsx#L171)

## Description

- [Description](./src/components/kits/Description/Component.tsx#L19) — 显示可组合的说明内容。

## Details

- [Details](./src/components/kits/Details/Component.tsx#L21) — 保留原生键盘与展开语义的按需阅读区域。

## Divider

- [Divider](./src/components/kits/Divider/Component.tsx#L19) — 在调用位置表达信息内容的分割。

## Field

- [Field](./src/components/kits/Field/Component.tsx#L19) — 关联字段标题与单个控件。

## Flex

- [Flex](./src/components/kits/Flex/Component.tsx#L20) — 按一维主轴排列界面项。

## GraphCanvas

- [GraphCanvas](./src/components/kits/GraphCanvas/Component.tsx#L27) — 节点负责各自的内容，画布负责世界坐标、手势和连线的生命周期。

## Grid

- [Grid](./src/components/kits/Grid/Component.tsx#L20) — 按二维轨道排列界面项，默认单列并自动适应窄屏。

## Group

- [Group](./src/components/kits/Group/Component.tsx#L7)

## Heading

- [Heading](./src/components/kits/Heading/Component.tsx#L42) — Heading 是界面板块的 H1 至 H6 结构与导航定位节点。
- [Title](./src/components/kits/Heading/Component.tsx#L105) — 文档流中的内容标题，和界面标题 Heading 共用同一个定义。
- [useHeadingLevel](./src/components/kits/Heading/Component.tsx#L27) — 按 Content 的嵌套层级选择标题级别。

## Help

- [Help](./src/components/kits/Help/Component.tsx#L23) — 显示可独立使用的帮助入口，浮层定位与阅读交互交给 tooltip。

## Icon

- [Icon](./src/components/kits/Icon/Component.tsx#L8)

## Input

- [Input](./src/components/kits/Input/Component.tsx#L42) — 编辑单行内容并呈现字段有效性，保持输入值与状态来源持续更新。

## InputRange

- [InputRange](./src/components/kits/InputRange/Component.tsx#L20) — 使用原生 min、max、step 和 value 调整连续数值。

## Json

- [Json](./src/components/kits/Json/Component.tsx#L8)

## kit

- [componentIdentityMarkerStructureViewLabelColor](./src/components/tools/kit/ComponentIdentityMarker/StructureViewOverlay.style.ts#L62)
- [componentIdentityMarkerStructureViewMaskBlur](./src/components/tools/kit/ComponentIdentityMarker/StructureViewOverlay.style.ts#L37)
- [componentIdentityMarkerStructureViewMaskColor](./src/components/tools/kit/ComponentIdentityMarker/StructureViewOverlay.style.ts#L31)
- [ComponentIdentityMarkerStructureViewTrigger](./src/components/tools/kit/ComponentIdentityMarker/ComponentIdentityMarkerStructureViewTrigger.tsx#L21) — 手动加载组件定位框开关，切换不重建原组件。
- [componentIdentityMarkerStructureViewTriggerOffset](./src/components/tools/kit/ComponentIdentityMarker/ComponentIdentityMarkerStructureViewTrigger.style.ts#L5) — 激活器距视口右侧和底部的共同距离。
- [getControllers](./src/components/tools/kit/controllerRegistry.ts#L28) — 取得由 kit 创建的组件定义对应的实时集合。
- [kit](./src/components/tools/kit/kit.ts#L240) — 将组件定义和核心渲染函数组合为组件入口，并提供已登记的实例集合。
- [KitContext](./src/components/tools/kit/kitContext.tsx#L119) — 在已建立的手工上下文范围内共享 `payloads`，供后代按名称或属性读取。
- [KitContextRoot](./src/components/tools/kit/kitContext.tsx#L24) — UIKitRoot 提供应用根节点；底层缺少提供者时沿用原生 Context 错误。
- [runCommand](./src/components/tools/kit/command.ts#L128) — 从当前 UIKitRoot 逐段匹配组件和控制器成员，立即启动任务。
- [useController](./src/components/tools/kit/controller.ts#L30) — 读取最近的 Kit 实例的 Controller，未找到时返回 undefined。
- [useKitContext](./src/components/tools/kit/kitContext.tsx#L141) — 读取当前可见范围内最近的 Kit 实例上下文，未找到时返回 undefined。
- [useNestingLevel](./src/components/tools/kit/nestingLevel.ts#L20) — 在同定义的 Kit 核心中读取并登记最终层级，供后代自动推导。

## Label

- [Label](./src/components/kits/Label/Component.tsx#L26) — 显示标题与说明，保持原生表单关联，浮层不参与字段布局。

## Link

- [Link](./src/components/kits/Link/Component.tsx#L20) — 保留原生导航和另开页面语义的链接。

## Loop

- [Loop](./src/components/kits/Loop/Component.tsx#L20) — 创建列表实例，内容工厂在条目作用域消费原始条目。

## Main

- [Main](./src/components/kits/Main/Component.tsx#L6) — 页面的主要内容，以原生 main 建立一级 Content。

## Markdown

- [Markdown](./src/components/kits/Markdown/Component.tsx#L29) — 渲染 children 中的 Markdown，renderers 的 content 接收已渲染子内容。
- [markdownBlockSpace](./src/components/kits/Markdown/styles.ts#L11) — Markdown 块内容之间的阅读间隔。

## Menu

- [Menu](./src/components/kits/Menu/Component.tsx#L46) — 用动作树组合典型命令菜单，自动安排每层的分组、图标、名称和提示。

## MessageBoard

- [MessageBoard](./src/components/kits/MessageBoard/Component.tsx#L22) — 面向操作结果的可访问反馈，不承担普通内容卡片职责。

## NavigationRegion

- [NavigationRegion](./src/components/kits/NavigationRegion/Component.tsx#L20) — 组织具名导航区域。

## NumberInput

- [NumberInput](./src/components/kits/NumberInput/Component.tsx#L92) — 编辑数字串，可在同一控件中查看范围和拖动调值。
- [numberInputBackground](./src/components/kits/NumberInput/styles.ts#L63) — 普通、焦点和禁用态的底色。
- [numberInputBorderColor](./src/components/kits/NumberInput/styles.ts#L71) — 统一反馈所在的边界颜色。
- [numberInputCaretColor](./src/components/kits/NumberInput/styles.ts#L116) — 编辑光标保持低于正文的对比度。
- [numberInputContentColor](./src/components/kits/NumberInput/styles.ts#L108) — 原生文本在禁用和结构查看时分别弱化与隐藏。
- [numberInputFillColor](./src/components/kits/NumberInput/styles.ts#L79) — 已覆盖范围的填色在获得焦点时使用品牌色。
- [numberInputMinHeight](./src/components/kits/NumberInput/styles.ts#L57) — 与 UIKit 单行控件共用的行高依据。
- [numberInputPaddingInline](./src/components/kits/NumberInput/styles.ts#L59) — 数字文字与外边界之间的横向留白。
- [numberInputRadius](./src/components/kits/NumberInput/styles.ts#L61) — 根边界的圆角。
- [numberInputWidth](./src/components/kits/NumberInput/styles.ts#L49) — 控件横向占位。

## Numeric

- [Numeric](./src/components/kits/Numeric/Component.tsx#L18) — 固定显示指定有效位数（默认3）；缺值与非有限数显示斜杠，输入变化持续更新。

## Page

- [Page](./src/components/kits/Page/Component.tsx#L24) — 页面根负责阅读范围；标题、说明与动作可省略，没有这些内容时保留原正文顺序。

## Panel

- [Panel](./src/components/kits/Panel/Component.tsx#L13) — 组织围绕当前主体的辅助信息，例如背景资料或指标说明。

## Percent

- [Percent](./src/components/kits/Percent/Component.tsx#L24) — 将分子与分母的比值呈现为百分数；缺值、非有限数或零分母整项显示斜杠。

## Popover

- [popover](./src/components/plugins/kits/Popover/popover.ts#L708) — 在组件内构建成对浮层能力，配置分别作用于触发端和正文端。

## Section

- [Section](./src/components/kits/Section/Component.tsx#L13) — 组织页面或文章主线中的一个主题。

## Select

- [Select](./src/components/kits/Select/Component.tsx#L21) — 有限选项的原生单选字段，持续消费值和选项来源。

## SelectInput

- [SelectInput](./src/components/kits/SelectInput/Component.tsx#L32) — 搜索并选择一项；输入时调用 onQuery，选择时交付选项。

## StableCell

- [createStableCellMemory](./src/components/kits/StableCell/stableCellMemory.ts#L150) — 汇集各格的实测和历史尺寸，结果变化时通过 onChange 通知布局读取。
- [StableCell](./src/components/kits/StableCell/Component.tsx#L22) — 按有效布局作用域观察自然内容，卸载只释放本次观察。

## Stat

- [Stat](./src/components/kits/Stat/Component.tsx#L18) — 承载任意读数、说明或组合内容。

## StatusLight

- [StatusLight](./src/components/kits/StatusLight/Component.tsx#L13) — 用状态对应的颜色和可选光晕提示读者。

## Tab

- [Tab](./src/components/kits/Tab/Component.tsx#L10)

## Table

- [Table](./src/components/kits/Table/Component.tsx#L36) — 按行列坐标渲染表格。

## Tabs

- [Tabs](./src/components/kits/Tabs/Component.tsx#L52)

## Text

- [Text](./src/components/kits/Text/Component.tsx#L23) — 显示纯文字，缺省使用段落，inline 使用 span，strong 表达原生重要性；显式 as 优先。

## TextArea

- [TextArea](./src/components/kits/TextArea/Component.tsx#L23) — 带原生字段身份的多行编辑，保留受控值与表单校验。

## UIKitRoot

- [UIKitRoot](./src/components/kits/UIKitRoot/Component.tsx#L12) — 在读取子内容前提交静态样式，文档级宿主不随组件卸载移除。

## Value

- [Value](./src/components/kits/Value/Component.tsx#L50) — Dode 交付原值时，根据当前实例选项选择渲染规则。

# foundation

- [capturePosition](./src/foundation/flow.ts#L15) — 记录组件的声明位置，供同名实例排序。
- [children](./src/foundation/index.ts#L30) — Resolves a `children` accessor and exposes the result as an accessor with a `.toArray()` helper.
- [createComponent](./src/foundation/index.ts#L32) — Invokes a component, wrapping the call in `untrack` so that reactive reads inside the component body don't subscribe the parent computation.
- [createContext](./src/foundation/index.ts#L10) — Creates a Context for sharing state with descendants of a Provider in the component tree.
- [createEffect](./src/foundation/createEffect.ts#L42) — 读取并跟踪来源，再执行不收集依赖的动作。
- [createMemo](./src/foundation/index.ts#L19) — Creates a readonly derived reactive memoized signal.
- [createRenderEffect](./src/foundation/createEffect.ts#L71) — 在渲染阶段跟踪来源，来源已就绪时默认同步提交首次结果。
- [createRoot](./src/foundation/index.ts#L33) — Creates a reactive root — an owner scope with its own `dispose()`.
- [Errored](./src/foundation/index.ts#L29) — Catches uncaught errors inside its subtree and renders fallback content instead.
- [flush](./src/foundation/index.ts#L15) — Synchronously processes the pending reactive queue, or runs `fn` in a synchronous flush scope before draining the queue.
- [For](./src/foundation/flow.ts#L61) — 直接接收列表 Source，在原生列表计算读取时取得当前可用值。
- [getOwner](./src/foundation/index.ts#L20) — Returns the current reactive **owner** — the lifecycle node that the next `cleanup()` / `onCleanup()` / `createSignal()` etc.
- [insert](./src/foundation/index.ts#L35) — Compiler-emitted primitive; not for hand-written code.
- [isDisposed](./src/foundation/index.ts#L21) — Returns `true` if the owner has been disposed.
- [isPending](./src/foundation/index.ts#L22)
- [Loading](./src/foundation/index.ts#L28) — Renders a `fallback` while pending async reads inside the subtree settle.
- [mapArray](./src/foundation/index.ts#L31) — Reactively maps an array, reusing the previously-mapped value for unchanged items.
- [mergeProps](./src/foundation/render.ts#L32) — 合并属性。
- [omitProps](./src/foundation/render.ts#L12) — 使用 Solid 的惰性过滤视图，支持 Props 对象及其 getter。
- [onCleanup](./src/foundation/createEffect.ts#L127) — 在当前作用域登记清理动作。
- [onMount](./src/foundation/createEffect.ts#L135) — 在组件首次渲染后执行一次回调。
- [render](./src/foundation/index.ts#L35) — Renders a component tree into a DOM element.
- [runWithOwner](./src/foundation/index.ts#L23) — Executes `fn` with the given `owner` set as the current owner.
- [Show](./src/foundation/flow.ts#L151) — 直接接收条件 Source，在原生条件计算读取时取得当前可用值。
- [untrack](./src/foundation/index.ts#L24) — Runs `fn` outside of any reactive tracking — reads inside `fn` will not subscribe the current scope.
- [useContext](./src/foundation/index.ts#L10) — Reads the current value of a context.

## createState

- [defineStatePlugin](./src/foundation/createState/plugins/state-plugin.ts#L120) — 定义可配置的 State 插件，exec 为每个实例提供附加成员。
- [isState](./src/foundation/createState/core.ts#L34) — 判断能否按 State 读取。

### tools

- [check](./src/foundation/createState/tools/check.ts#L22) — 判断来源当前是否符合条件。
- [createState](./src/foundation/createState/tools/createState.ts#L170) — 创建独立可写的 State。
- [createStateFromAccessor](./src/foundation/createState/tools/createStateFromAccessor.ts#L13) — 把第三方只读信号接入 State。
- [createStateFromSignal](./src/foundation/createState/tools/createStateFromSignal.ts#L17) — 把第三方信号接入 State。
- [set](./src/foundation/createState/tools/set.ts#L25) — 更新来源。
- [slice](./src/foundation/createState/tools/slice.ts#L14) — 返回本次结果的 Promise。
- [source](./src/foundation/createState/tools/source.ts#L24) — 映射来源，保留 State 的响应能力。
- [src](./src/foundation/createState/tools/src.ts#L32) — 让普通函数也能接收 Source。
- [state](./src/foundation/createState/tools/state.ts#L24) — 取得可读写的 State，传已有节点时默认复用。
- [toStateString](./src/foundation/createState/tools/to-state-string.ts#L15) — 把 State 的当前值转成字符串，并跟踪后续变化。
- [val](./src/foundation/createState/tools/val.ts#L64) — 在需要运算或判断时读取当前值，并跟踪依赖。
- [withDefault](./src/foundation/createState/tools/with-default.ts#L45) — 给 null 和 undefined 补默认值，输入是 State 时持续跟踪当前选中的来源。
