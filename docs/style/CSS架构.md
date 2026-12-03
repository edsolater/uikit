# CSS 架构

UIKitRoot 是标准应用的统一接入组件，组合独立根上下文、样式接入与默认主题。业务渲染 `<UIKitRoot><App /></UIKitRoot>`，无需在 HTML 准备样式宿主或手动挂载。

静态 CSS 只有一条基础加载链：UIKitRoot 导入 `src/css/uikit-root.css`，由其声明层顺序并导入 `reset.css`。包根通过导出的 UIKitRoot 接入这条链。uikit-root 是基础 CSS 入口，不承载根组件的尺寸或主题规则；这些规则属于 `UIKitRoot.style.ts`。

组件和插件通过各自的 `.style.ts` 登记自己拥有的外观、部分与状态。Pieces 提供 Token、Mixin、条件与计算材料，不放自动生效的页面或裸控件皮肤。独立材料例如 `pieces/tokens/color/seeds.ts` 在 `:root` 提供颜色变量来源，并未给具体节点设置背景或边框；Root 和控件如何消费材料，由各自样式决定。

```mermaid
flowchart TD
    Root[UIKitRoot：根上下文与样式接入] --> Block[Block：真实承载边界]
    Root --> RootStyle[UIKitRoot.style.ts：根尺寸与默认主题]
    Root --> AppCSS[uikit-root.css：层顺序与 Reset 汇总]
    AppCSS --> Reset[reset.css：浏览器重置]
    RootStyle --> Materials[Style System Pieces：独立材料]
    Components[组件与插件：各自外观和状态] --> Materials
```

组件静态导入负责登记规则。UIKitRoot 在读取子内容前同步调用 `cssRoot.mount({ createHost: true })`，编译成功后才创建缺失的 `style#css-root`，已有有效宿主则复用并保留前缀。宿主是文档级源账本的投影，多个 Root 共用，组件卸载不删除。编译失败保留已有成功结果，不产生空宿主；同名非 style 元素或不可用样式表明确报错。

只使用底层 Style System 的项目自行安排 CSS 与宿主：可单独导入公开的 `css/uikit-root.css`，使用默认要求已有宿主的 `cssRoot.mount()`，或明确选择 `createHost`。完整机制见 [Style System 架构](../../src/style-system/architecture.md)。

Root 的主题只作用于自己的真实根，并通过自然继承影响内容；子组件继续拥有自己的外观。UIKit 不给裸 HTML 控件安装皮肤，不强制全局动效、dialog 动画或滚动条设计。
