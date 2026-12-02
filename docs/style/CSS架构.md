# CSS 架构

UIKit 的手写 CSS 由 `reset.css` 负责浏览器默认行为重置，由应用自己的 `app-root.css` 负责全局或应用根样式，例如视口高度。本仓库的应用根样式位于 `src/css/app-root.css`，由示例应用入口显式导入，不并入 `all-base.css` 或包根自动入口。`all-base.css` 汇总 Reset 并声明样式层顺序，包根导入这一入口。

组件和插件通过各自的 `.style.ts` 登记自己拥有的外观、部分与状态；具体边界见 [样式文件写法](样式文件写法.md)。Style System 的 Pieces 提供 Token、Mixin、条件与计算材料，不放自动生效的页面或原生控件皮肤。

材料的独立性由领域决定：例如 `pieces/tokens/color/seeds.ts` 在 `:root` 提供不面向具体组件的主题颜色变量来源，并未给具体界面节点设置背景或边框，独立存在于 Style System。BasicUikitTheme 与控件如何消费这些材料，分别由自己的样式文件决定。

`BasicUikitTheme` 是可选的 Kit 组件，以 Block 为真实根，为所包裹内容提供可继承的默认排版与主题外观。业务显式渲染它，或者建立自己的主题。其样式只匹配自身，不通过后代标签重写子组件；颜色材料仍使用现有文档根主题来源。

```mermaid
flowchart TD
    App[应用：选择主题与根样式] --> Theme[BasicUikitTheme：自身主题边界]
    Theme --> Block[Block：真实承载边界]
    App --> Components[组件与插件：各自外观和状态]
    Theme --> Materials[Style System Pieces：复用材料]
    Components --> Materials
    Reset[reset.css：浏览器重置] --> Document[浏览器文档]
```

静态导入负责登记规则，应用在渲染前调用 `cssRoot.mount()`。登记组件规则不等于实际采用主题；没有对应组件节点时，规则不会给页面安装那套外观。单独导入 Style System 不登记组件规则。完整运行链见 [Style System 架构](../../src/style-system/architecture.md)。

UIKit 不再通过包入口给裸 HTML 控件设置统一皮肤，也不强制文档动效、dialog 动画或滚动条设计。这些旧全局策略退出；实际组件需要的表现由对应主体拥有。浏览器继续负责生成 CSS 的层叠、继承和渲染。
