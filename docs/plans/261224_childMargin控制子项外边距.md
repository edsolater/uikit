# 用 childMargin 控制子项外边距

**状态：TODO，尚未实施。** 本计划负责[全局图](#全局图)中从父组件选择处理方式到浏览器呈现子项间距的部分。上游[组件默认 Margin 与布局 Gap](261223_组件默认Margin与布局Gap.md)已交付组件自身外边距和布局间距。本次调整 Panel、Card 的内部边缘处理，保留上游的其余行为。

在 Panel 里直接放一个 Heading 和两段 Text，标题上方和末段下方应只留下 Panel 的 padding。标题与正文、段落之间仍按普通文档流排版。调用方无需为了收边增加 Content，也无需清零每个子项的 margin。把两个这样的 Panel 放入 Grid 后，面板间距仍由 Grid 的 gap 决定。

## 全局图

```mermaid
flowchart LR
    own["子项提供自身 margin"] --> parent{"父组件选择子项处理方式"}
    parent --> trim["trim 只裁块方向首尾"]
    parent --> reset["reset 清除流内直接子项两轴 margin"]
    parent --> keep["不调用，沿用原生排版"]
    reset --> gap["Flex、Grid 另行提供 gap"]
    reset --> standalone["独立 Container 沿用原排版"]
    trim --> result["浏览器呈现边缘和相邻距离"]
    gap --> result
    standalone --> result
    keep --> result
```

## 改动前结构

路径增改按当前 Git HEAD 标记。上一轮已在工作区新增 Panel.style.ts 和《组件的 Margin 与 Gap》，尚未提交。实施时在这两份已有文件上修改，保留 Panel 的独立宿主和普通流边界。下列职责描述以接手时的工作区为准。

```text
src/components/kits/Content/Content.style.ts【文件】原生裁切块方向首尾
src/components/kits/Heading/Heading.style.ts【文件】HeadingRegion 裁切标题单元内部的块边距
src/components/kits/Description/Description.style.ts【文件】裁切说明内部的块边距
src/style-system/index.ts【文件】导出现有样式材料
src/components/kits/Content/semantic-content.browser.test.tsx【文件】要求 Panel 和 Card 保留首尾外边距
src/components/kits/Board/Board.browser.test.tsx【文件】要求 Card 不裁边
Architecture.md【文件】说明组件依赖与间距来源
src/style-system/architecture.md【文件】说明 Mixin 声明组合职责
src/components/kits/Card/Card.style.ts【文件】在 Board 材质上建立普通流边界，保留子项四侧外边距
src/components/kits/Container/Container.style.ts【文件】独立 Container 与 Flex、Grid 共用直接子项重置规则
```

## 目标结构

父组件通过 JSS Mixin 选择如何处理子项。Mixin 只生成相应的 CSS 声明或子项规则。组件继续决定自己的 display、padding、margin 和 gap。只需要收边时直接使用样式能力，显式 Content 仍可提供独立内容区域和标题层级。

```text
src/style-system/pieces/mixins/childMargin.ts【新增，文件】childMargin 提供 trim 和 reset 两种行为
src/style-system/index.ts【更新，文件】从样式系统入口导出 childMargin
src/style-system/pieces/conditions/layout.ts【保留，文件】inFlowItem 标识参与重置的子项
src/components/kits/Content/Content.style.ts【更新，文件】使用 trim 保留现有收边
src/components/kits/Heading/Heading.style.ts【更新，文件】仅 HeadingRegion 使用 trim
src/components/kits/Description/Description.style.ts【更新，文件】使用 trim 保留说明内部收边
src/components/kits/Panel/Panel.style.ts【新增，文件】使用 trim 收齐辅助区域内容
src/components/kits/Card/Card.style.ts【更新，文件】使用 trim 收齐卡片内容
src/components/kits/Board/Board.style.ts【保留，文件】独立 Board 维持原排版
src/components/kits/Container/Container.style.ts【更新，文件】使用 reset 接管原直接子项规则
src/components/kits/Flex/Flex.style.ts【保留，文件】flexGap 继续决定间距
src/components/kits/Grid/Grid.style.ts【保留，文件】gridGap 继续决定间距
src/components/kits/Content/semantic-content.browser.test.tsx【更新，文件】验证承载体的实际内外距离
src/components/kits/Board/Board.browser.test.tsx【更新，文件】区分 Card 和独立 Board 的裁边行为
docs/style/组件的Margin与Gap.md【新增，文件】说明承载体收边与布局重置的区别
Architecture.md【更新，文件】记录样式复用和组件依赖边界
src/style-system/architecture.md【更新，文件】说明 childMargin 的声明组合职责及其与 rules 的调用关系
```

## 执行链路

```mermaid
flowchart TD
    flow["Content、Panel、Card、HeadingRegion、Description"] --> t["childMargin('trim')"]
    t --> edge["在当前主体声明 margin-trim: block"]
    layout["Flex、Grid 或独立 Container"] --> root["同一个 Container 根"]
    root --> r["childMargin('reset')"]
    r --> direct["仅对直接匹配 inFlowItem 的子项声明 margin: unset"]
    edge --> css["rules 编译为 CSS，浏览器按真实嵌套应用"]
    direct --> css
```

## 施工步骤

实施前以当时的 Git 基准复核上游文件状态，再运行文档检查。

`bun run scriptkit:check-plan-doc docs/plans/261224_childMargin控制子项外边距.md`

1. **先验证两种输出。** 通过样式系统入口组合 Mixin，检查编译结果。trim 只产生原生块向裁边。reset 沿用现有 `:is(#root, :root)` 规则的作用范围和优先级。若选择器误伤后代或无法覆盖原本能覆盖的组件默认值，先解决该差异，暂停迁移。
2. **迁移已有行为。** 用 Mixin 接管 Content、HeadingRegion、Description 和 Container 的原声明，移除重复规则。Flex 和 Grid 继续共用 Container。核对原有浏览器用例和实际渲染，确认独立 Container 的行为、尺寸查询和布局间距均未改变。
3. **让 Panel 和 Card 直接收边。** 保留 flow-root 和自身默认 margin-block。Panel 保持独立的 aside 根和原有标题层级，Card 继续复用 Board 材质。更新原先要求保留子项四边及 Card 不裁边的断言。若需要额外 DOM、隐式 Content 或修改 Board 才能实现，停止并复查样式归属。
4. **核对调用和文档。** 检查已有显式 Content 的语义和标题层级，不批量移除包装。按实际行为同步 Panel、Card 的规格、[样式文章](../style/组件的Margin与Gap.md)、[Kit 公约](../guide/Kit公约.md)、[语义组件](../guide/语义组件.md)与架构说明。历史 Plan 保留原验收记录。

5. **更新 Architecture。** 按实际实现，在根 Architecture.md 说明承载体直接使用 Mixin，Flex 和 Grid 共用 Container。在 src/style-system/architecture.md 说明 Mixin 的两种输出如何进入 rules。

## 验收要求

- **Architecture 验收。** 从组件样式追到 Mixin 导出和编译结果，逐项核对 Architecture.md 与 src/style-system/architecture.md 是否与实际目录、文件职责、依赖关系和执行链路一致。

在最新稳定版 Chrome 中测量真实元素边界。仅检查 margin 计算值无法证明浏览器已裁切边缘。

- **普通流**　给首尾子项设置不同的块向正外边距和显式行内外边距。Panel、Card、Content 的块首尾只剩容器自身边框与内边距，行内间距保留。相邻可折叠的正外边距取较大值。切换竖排后按块轴裁边。独立 Board 和普通 div 不新增裁切。
- **组合**　Grid 内放两张 Card，卡内放标题、说明和 Flex。改变外层 gap 只改变卡间距。Flex 横排、纵排、换行和 Grid 多列在 gap 为零时均无子项默认外边距残留。默认及 compact 等已有配置继续生效。独立 Container 仍只重置流内直系子项，孙级保留自身间距。
- **边界**　dialog、popover、全屏及 absolute、fixed 插件标记的项目保留原排除行为。Panel 的单根身份、区域名称、Controller、自动和显式标题层级不变。显式嵌套 Content 继续建立自己的标题范围。标题与说明的内部距离不丢失。
- **交付**　核对生成的选择器与源码调用，运行类型、单元、浏览器和示例检查。发现重复重置、依赖调用方补偿或旧文档仍要求额外 Content 时不通过。实施后用 ScriptKit Check Plan Result 复核本计划，记录实际结果。

`bun run scriptkit:check-plan-result docs/plans/261224_childMargin控制子项外边距.md`

## 分工与审查

按[仓库入口](../../AGENTS.md)、[任务分工](../../../ai-rules/rules/Agent-Crew-业务军队/规则.md)、[第一性原理](../../../ai-rules/rules/Code-第一性原理.md)和[样式文件写法](../style/样式文件写法.md)约束职责。实施获授权后由独立执行者完成样式与验证，检查者核对原始用途、选择器和真实布局，负责人亲验结果。

方案审查保留 Container 作为 reset 的唯一调用处，避免重复生成规则或改变独立 Container。当前无待裁决的行为分叉。嵌套选择器能否保留原有优先级须在实施第一步验证。本文只登记 TODO。
