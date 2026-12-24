# 组件默认 Margin 与布局 Gap

本计划承接[组件的 Margin 与 Gap](../style/组件的Margin与Gap.md)，覆盖[全局图](#全局图)中从组件组合到浏览器呈现的全部分支。设计范围与验收条件已审查，实施状态见[实施详情](../../agents/运行方案/261223_组件默认Margin与布局Gap_实施详情.md)。

Panel 内的两段说明用各自的 margin-block 分隔。用 Content 包住说明后，首尾收齐，中间仍按文档流排版。“保存”和“取消”需要横向等距时放进 Flex。多个 Panel 放进 Grid 后，调整列间距不应改变面板内部。

## 全局图

```mermaid
flowchart LR
    input["调用方选择组件和排列关系"] --> own["组件提供默认 margin-block"]
    own --> direct["直接放置或由 Panel、Card 承载"]
    own --> flow["Content 只裁块方向首尾"]
    own --> layout["Flex、Grid 清除直系子项 margin"]
    layout --> gap["布局提供默认或指定的 gap"]
    direct --> output["浏览器呈现外沿和相邻距离"]
    flow --> output
    gap --> output
```

## 改动前结构

现有 [Flex](../../src/components/kits/Flex/Flex.tsx) 和 [Grid](../../src/components/kits/Grid/Grid.tsx) 都渲染 [Container](../../src/components/kits/Container/Container.style.ts)，由它重置流内直系子项的 margin。两者已有 `1rem` 默认 gap。本轮沿用这条路径，不预设横排必须更紧，也不改变单独使用 Container 时的行为。

| 现有职责 | 目标职责 |
| --- | --- |
| [Content.style.ts](../../src/components/kits/Content/Content.style.ts) 在块方向裁切，把直系子项水平 margin 全部清零，还为 HeadingRegion 分配上下间距 | Content 只裁块方向首尾，保留行内方向的显式 margin。标题按层级所需的默认外边距交给 Heading，避免脱离 Content 后丢失 |
| [Panel](../../src/components/kits/Panel/Panel.tsx) 通过 Content 获得 aside 宿主、标题层级和裁边 | Panel 保留辅助区域语义和原有自动标题层级，解除对子项间距的干预 |
| [Card](../../src/components/kits/Card/Card.tsx) 经 renderBoard 复用材质，[Card.style.ts](../../src/components/kits/Card/Card.style.ts) 采用普通块排版 | 保留材质与内部自然间距，给 Card 自身定义外边距，避免改变独立 Board 的网格排版 |
| 各组件已有不同默认值，例如 Description 有块向间距 | 核查全部公开信息和交互组件，按用途确定默认 margin-block，保留合理的零值 |

```text
package.json【文件】注册 UIKit 开发和 ScriptKit 检查命令
Architecture.md【文件】说明 Panel 复用 Content 的调用关系和间距来源
docs/guide/Kit公约.md【文件】说明信息组织与组件样式决策的分工
src/components/kits/【目录】提供公开组件及各自的样式、测试和示例
src/components/kits/Panel/Panel.tsx【文件】使用 Content 呈现辅助信息
src/components/kits/Panel/SPEC.md【文件】说明辅助区域沿用 Content 的排版
src/components/kits/Card/Card.style.ts【文件】让承载体采用普通块排版
src/components/kits/Content/Content.style.ts【文件】裁切块首尾，清除子项水平外边距并分配标题间距
src/components/kits/Content/Content.browser.test.tsx【文件】验证块级边缘与内容间距
src/components/kits/Heading/Heading.style.ts【文件】根据标题层级决定标题单元的字号
src/components/kits/Container/Container.style.ts【文件】重置正常流直系子项外边距
src/components/kits/Flex/Flex.style.ts【文件】提供 flexGap 默认值、紧密排列和显式配置
src/components/kits/Grid/Grid.style.ts【文件】提供 gridGap 默认值和显式配置
src/style-system/pieces/conditions/layout.ts【文件】由 inFlowItem 排除定位与浮层
```

## 目标结构

```text
package.json【更新，文件】接入 ScriptKit 的 Plan 文档与结果检查命令
Architecture.md【更新，文件】更新 Panel 依赖、标题层级来源与三种排版的间距边界
docs/guide/Kit公约.md【更新，文件】补充默认外边距、承载体与布局的分工
src/components/kits/【更新，目录】按全部公开信息组件的用途补齐默认 margin-block，验证组合和示例
src/components/kits/Panel/Panel.tsx【更新，文件】保留辅助区域与标题层级，解除隐式裁边
src/components/kits/Panel/Panel.style.ts【新增，文件】定义 Panel 自身的默认 margin-block
src/components/kits/Panel/SPEC.md【更新，文件】说明默认保留子项间距与显式组合方式
src/components/kits/Card/Card.style.ts【更新，文件】定义卡片外边距，保留 renderBoard 的承载材质
src/components/kits/Content/Content.style.ts【更新，文件】只裁块方向首尾，保留行内方向，移交标题间距
src/components/kits/Content/Content.browser.test.tsx【更新，文件】验证行内换行、动态变化与块级收边
src/components/kits/Heading/Heading.style.ts【更新，文件】由 HeadingRegion 按层级决定默认外边距
src/components/kits/Container/Container.style.ts【保留，文件】重置正常流直系子项外边距
src/components/kits/Flex/Flex.style.ts【保留，文件】提供 flexGap 默认值、紧密排列和显式配置
src/components/kits/Grid/Grid.style.ts【保留，文件】提供 gridGap 默认值和显式配置
src/style-system/pieces/conditions/layout.ts【保留，文件】由 inFlowItem 排除定位与浮层
```

### 运行时怎样得到间距

```mermaid
flowchart TD
    kit["Kit 渲染组件的真实根"] --> parent{"哪个父级直接排列这个根？"}
    parent -->|"普通流、Panel 或 Card"| keep["保留组件 margin"]
    parent -->|"Content"| trim["保留内部相邻距离，只裁块首尾 margin"]
    parent -->|"Flex 或 Grid"| reset["Container 仅重置正常参与布局的直系子项"]
    reset --> gap["Flex 或 Grid 应用行列 gap"]
    keep --> rect["读取子项边界与容器内容边界"]
    trim --> rect
    gap --> rect
```

图中分支描述样式生效范围。继续用 `kit()` 和组件样式表达这些关系，无需为此增加 Layout 基类、运行时父级查询或业务开关。

## 施工步骤

在 UIKit 根目录运行文档检查。Plan 有改动时重新检查，施工后运行对应的结果检查并逐项复核证据。

`bun run scriptkit:check-plan-doc docs/plans/261223_组件默认Margin与布局Gap.md`

1. **让 Content 遵循普通文档流。** 保留 `flow-root` 与 `margin-trim: block`，移除直系子项的 `margin-inline` 重置。用普通文档流作对照，比较显式左右 margin、文字混排与换行。验证首尾块收齐和相邻块自然折叠。
2. **分开承载与排版。** 用现有 Panel 和嵌套标题记录改前的标签、层级、定位 ID 和区域名称。解除隐式 Content 排版时，保留单一 aside 根、label、Controller 和层级行为。核查依赖旧裁边的调用，确实表达文档排版的地方显式组合 Content，避免给所有 Panel 自动补回同一层。若标题层级发生变化，先解决层级与裁边的耦合。Card 同步验证内部首尾 margin 和 padding。
3. **从代表组件推广至全部信息组件。** 先用 Button、行内与段落 Text、Heading、Description 和两种承载体验证默认值，再从[公开入口](../../src/index.ts)逐项查到实际根和复用关系。默认只设 `margin-block`，记录沿用、补齐或取零的理由。组合组件检查图标与文字、字段与控件等内部关系，避免同一信息单元内外重复增加间距。Piv、Dode 和纯布局组件不加默认 margin。不能靠全局 reset 或逐页抵消完成推广。
4. **回查消费方。** 对照真实调用与浏览器结果更新相关 SPEC、示例和[Kit 公约](../guide/Kit公约.md)。实施详情另记在 `agents/运行方案/`，覆盖受影响的调用方、验证结果和偏差。
5. **更新 Architecture。** 按实际实现，在 [Architecture.md](../../Architecture.md) 中写明 Panel 的依赖、Heading 层级来源、Content 收边、Container 重置与 Flex、Grid 的 gap 归属。

## 验收要求

用 Bun 在最新稳定版 Chrome 中启动现有浏览器测试。固定字体和容器宽度，排除文本空格、额外分布对齐等因素。比较实际边界坐标，计算容器内容边缘时扣除边框与 padding。裁切效果不能只靠读取 CSS 声明判定。

- **行内按钮与文字**　组件默认没有行内方向的外边距。给按钮显式设置不对称的 `margin-inline`，在 Content 和普通文档流中比较单行与换行后的相对位置，两者一致。
- **Content 单项、多行、动态增删、标题与段落**　首块和末块的外侧块向 margin 被裁掉。相邻块在可折叠时按浏览器规则折叠。改变容器宽度或隐藏再恢复首项后，文字与标点仍按普通文档流排版。
- **Flex 横排、纵排、换行及 Grid 多行多列**　默认间距由各自的 gap 提供。Flex 的 compact 生效。两者显式设零时无残余子项 margin。改变子项默认 margin 不改变同一布局的间距。
- **Grid 内两张 Card，一张放说明，另一张放 Flex 操作组**　只改 Grid 的 gap，卡内距离不变。只改内层 Flex 的 gap，卡片之间的距离不变。
- **Panel 直接放子项与显式嵌入 Content**　前者保留子项首尾和水平 margin，后者只裁块方向首尾，保留显式水平 margin。核对区域名称、根节点、标题自动层级及显式级别。
- **定位、全屏、对话框和浮层**　沿用原有排除范围，居中和锚点距离不受流内重置影响。

- **Architecture 验收。** 核对实际目录、文件职责、依赖关系和执行链路是否与架构文档一致。从 Panel 到宿主、从 Heading 到层级来源、从 Flex 和 Grid 到 Container 及其样式逐条核对真实调用链。根架构文档中的依赖关系和间距职责须与这些路径一致。

- 逐项核对公开组件覆盖记录，用实际页面检查紧凑控件、正文和卡片组合，交用户验收视觉密度。只验证按钮、只通过类型检查或依赖调用方逐项清零均不能交付。

`bun run scriptkit:check-plan-result docs/plans/261223_组件默认Margin与布局Gap.md`

## 分工与待验证项

按[仓库入口](../../AGENTS.md)、[现役分工](../../../ai-rules/rules/Agent-Crew-业务军队/规则.md)和[计划实施要求](../how-to-apply-plan.md)执行。实施者按[样式文件写法](../style/样式文件写法.md)完成组件改动，独立检查者核对机制和实际差异，负责人按验收要求亲验。具体 margin 数值由组件场景确定。横排需要统一距离时使用 Flex，由它提供 gap。
