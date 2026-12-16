# CSS 架构

UIKitRoot 是标准应用的统一接入组件，组合独立根上下文、样式接入与默认主题。业务渲染 `<UIKitRoot><App /></UIKitRoot>`，无需在 HTML 准备样式宿主或手动挂载。

静态 CSS 只有一条基础加载链：UIKitRoot 导入 `src/css/uikit-root.css`，由其声明层顺序并导入 `reset.css`。包根通过导出的 UIKitRoot 接入这条链。uikit-root 是基础 CSS 入口，不承载根组件的尺寸或主题规则；这些规则属于 `UIKitRoot.style.ts`。

组件和插件通过各自的 `.style.ts` 登记自己拥有的外观、部分与状态。Pieces 提供 Token、Mixin、条件与计算材料，不放自动生效的页面或裸控件皮肤。独立材料例如 `pieces/tokens/color/seeds.ts` 在 `:root` 提供颜色变量来源，并未给具体节点设置背景或边框；Root 和控件如何消费材料，由各自样式决定。

## 字体族由全局唯一定义

Reset 与 UIKitRoot 同属全局管理层。全局统一管理各个语义环境的字体族，每个环境只有一处定义。当前 [UIKitRoot.style.ts](../../src/components/kits/UIKitRoot/UIKitRoot.style.ts) 提供正文环境。Reset 可以为 `code`、`pre` 等原生标签统一指定代码环境的字体族，例如等宽字体。当前沿用浏览器为这些标签提供的默认环境。

组件通过内容语义选择标签，标签激活相应环境，后代自然继承。Markdown 用 `code` 表达行内代码，用 `pre` 包裹 `code` 表达代码块。Database 的 JSON 视图在普通文本环境里保留缩进和折行，沿用正文的字体族。组件不能为了换字体而改用无关的语义标签。

组件决定文字表达的信息和层次，字体族由全局环境决定。组件、插件、浮层和页面都沿用 CSS 继承，不能用 `font-family`、`font` 简写、局部 Token、内联样式或脚本另选字体族。JSON、Markdown、代码和数字遵循同一规则。需要区分信息层次时，只声明实际需要的字号、字重、行高等属性。

Canvas 等独立绘制环境在绘制文字时读取宿主的计算字体族。例如，设置画布文字字号时使用 `` context.font = `12px ${getComputedStyle(canvas).fontFamily}` ``。宿主未继承到预期字体时，先检查根节点接入与 Reset。

**只有用户明确指定的具体场景才允许组件自行选择字体族。** 发现特殊需求时，先向用户说明场景和理由。未取得明确指定前，继续继承全局字体族。

```mermaid
flowchart TD
    Root[UIKitRoot：根上下文与样式接入] --> RootNode[Piv：真实应用根]
    Root --> RootStyle[UIKitRoot.style.ts：根尺寸与默认主题]
    Root --> AppCSS[uikit-root.css：层顺序与 Reset 汇总]
    AppCSS --> Reset[reset.css：浏览器重置]
    RootStyle --> Materials[Style System Pieces：独立材料]
    Components[组件与插件：各自外观和状态] --> Materials
```

组件静态导入负责登记规则。UIKitRoot 在读取子内容前同步调用 `cssRoot.mount({ createHost: true })`，编译成功后才创建缺失的 `style#css-root`，已有有效宿主则复用并保留前缀。宿主是文档级源账本的投影，多个 Root 共用，组件卸载不删除。编译失败保留已有成功结果，不产生空宿主；同名非 style 元素或不可用样式表明确报错。

只使用底层 Style System 的项目自行安排 CSS 与宿主：可单独导入公开的 `css/uikit-root.css`，使用默认要求已有宿主的 `cssRoot.mount()`，或明确选择 `createHost`。完整机制见 [Style System 架构](../../src/style-system/architecture.md)。

Root 的主题只作用于自己的真实根，并通过自然继承影响内容；子组件继续拥有自己的外观。UIKit 不给裸 HTML 控件安装皮肤，不强制全局动效、dialog 动画或滚动条设计。
