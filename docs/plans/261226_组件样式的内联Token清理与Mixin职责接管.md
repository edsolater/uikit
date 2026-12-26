# 组件样式的内联 Token 清理与 Mixin 职责接管

**审阅稿，尚未实施。** 用户在 Select 中指出两件事。需要独立修改的 Token 应当有变量名，局部条件值先考虑 Atom。选项的选中底色已经归 paint 掌管，正式样式就应当通过它表达。本计划负责[全局图](#全局图)中从辨认现有样式的用途到组件作者和界面使用者取得结果的全过程。

## 从选项选中时的底色开始

[Select 的选项](../../src/components/kits/Select/Select.style.ts)在 `background` 中创建了 `select-option-background`。读者要展开配置，才能看出它只在选中时着色。如果没有独立覆盖需求，且选中时只需改变底色，目标写法如下。

```ts
const isChecked = stateCondition('&:checked')

rules('.Select-option', [
  space({ padding: '0.5em 0.75em' }),
  paint({
    bg: atom('transparent', {
      [isChecked]: colorMix([accentColorTheme, 0.16], 'transparent'),
    }),
  }),
])
```

**两个决定彼此独立。** 如果选项底色确实需要独立修改，就在使用前声明 Token，仍交给 `paint({ bg: optionBackground })`。只把 Token 提到外面仍会绕过 paint。只把 background 改成 paint 仍可能在参数中创建 Token。

## 全局图

```mermaid
flowchart TD
  A[组件、插件和示例的现有样式] --> B[确认界面用途、使用者和实际覆盖]
  B --> C{值需要独立身份吗}
  C -->|需要| D[引用已有 Token 或单独声明]
  C -->|无需| E[直接值、计算式或局部 Atom]
  B --> F{谁掌管这项视觉效果}
  F -->|已有职责| G[使用负责的 Mixin，确认缺口后补齐]
  F -->|无对应职责或必要的底层控制| H[保留有依据的普通 CSS]
  D --> I[同一部分在 rules 中组合一次]
  E --> I
  G --> I
  H --> I
  I --> J[作者能找到控制点并读懂视觉意图]
  I --> K[编译器生成 CSS，浏览器响应状态和实例覆盖]
```

## 范围与现状

范围限 UIKit 的组件、插件、结构查看工具、应用页面和示例，包含样式系统内的示例。逐项查看 `.style.ts` 中的声明、共享片段及其实际调用，追到提供能力的 Mixin 和生成器。覆盖 Menu 的现有样式，不改 Menu 功能。全局 reset、业务项目、其他库和样式编译协议不在范围内。[数组、seq 与同名声明覆盖](261226_样式值数组与seq及同名声明覆盖.md)另行实施和验收，本计划不以它为前提。

成文时在 64 个样式文件的 206 处顶层 `rules()` 调用中，初查发现 16 个文件有 31 处内联 `token()` 或局部生成器调用，17 个文件有 36 处直接写在声明对象中的 `background`。两组有重叠。初查未穷尽间接创建、别名和共享对象，数量只用于复核范围。全部普通 CSS 都要审查。

## 改动前结构

结构表以成文时的 Git 提交 `24ead4a2` 为基准。调用统计和 Select 示例针对当前工作区。工作区已拆出 [paint](../../src/style-system/pieces/mixins/base/paint.ts)、[elevation](../../src/style-system/pieces/mixins/base/elevation.ts) 和 [clickable](../../src/style-system/pieces/mixins/effects/clickable.ts)，并已重排组件样式。目标表中的路径增删均属于此前的拆分，实施时沿用现有文件，不重复增删。

```text
src/components/kits/Select/Select.style.ts【文件】不透明度、光标、原生外观和选项背景均在使用处创建 Token
src/components/kits/Button/Button.style.ts【文件】按钮光标在 clickable 参数中调用 buttonToken，带加载和禁用状态
src/components/plugins/kits/menu/menu.style.ts【文件】菜单项在使用处创建背景、透明度和光标变量
src/app/example-dashboard/pages/ExampleDashboard.style.ts【文件】页面背景包含多层渐变，部分区域只需要纯色
src/style-system/pieces/mixins/appearance.ts【文件】paint 负责配色，与整体层次在同一文件中定义
src/style-system/pieces/mixins/interaction.ts【文件】clickable 组合光标和焦点反馈，内部也有内联 Token
src/style-system/architecture.md【文件】说明样式值、变量及其状态如何编译
Architecture.md【文件】说明组件登记样式和应用挂载样式的边界
```

## 目标结构

```text
src/components/kits/Select/Select.style.ts【更新，文件】按主体决定不透明度作用域、选项配色和原生外观 [1]
src/components/kits/Button/Button.style.ts【更新，文件】保留加载和禁用反馈，光标消费处只接收所需值
src/components/plugins/kits/menu/menu.style.ts【更新，文件】保留当前项与禁用项的反馈，去除使用处的 Token 创建
src/app/example-dashboard/pages/ExampleDashboard.style.ts【更新，文件】纯色归 paint，按图层用途保留页面背景效果
src/style-system/pieces/mixins/appearance.ts【删除，文件】工作区已由 base 下的 paint 和 elevation 分别接管
src/style-system/pieces/mixins/interaction.ts【删除，文件】工作区已由 effects 下的 clickable 接管
src/style-system/pieces/mixins/base/paint.ts【新增，文件】声明=paint 负责前景色与背景色，保持 bg 只设置颜色的契约 [2]
src/style-system/pieces/mixins/base/elevation.ts【新增，文件】工作区已有的 elevation 负责整体不透明度与阴影
src/style-system/pieces/mixins/effects/clickable.ts【新增，文件】声明=clickable 统一交付点击反馈，内部按需独立声明 Token，保留各宿主的状态和地址
src/style-system/architecture.md【更新，文件】记录基础 Mixin 和具体效果的分工、局部取值与独立变量的发布位置
Architecture.md【更新，文件】记录组件经样式入口组合 Mixin、登记并挂载的路径
```

[1 Select 的四处取值](#详情1-select-的四处取值) · [2 配色与其他视觉职责](#详情2-配色与其他视觉职责)

## 结构详情

### 详情1 Select 的四处取值

| 位置 | 拟用写法与前提 | 必须看到的结果 |
| --- | --- | --- |
| 根控件不透明度 | 由 `baseOpacity` 派生具名局部 Token，地址放在控件上 | 禁用或弱化只影响对应实例，不能退回只在根环境匹配状态 |
| 光标 | 无专用覆盖时用 `clickable`，同时核对 `focusColor` 能否接管原焦点轮廓 | 普通和禁用光标正确，键盘焦点轮廓、颜色和偏移保留 |
| 原生外观 | 用 Atom 在 `@supports` 下选择 `base-select`，保留 CSS 的 `appearance` | 默认值为 `auto`，支持时启用原生选择面板样式 |
| 选项底色 | 按开头示例，存在独立控制需求时保留对应 Token | 选中得到主题混色，取消后恢复透明，焦点和选择状态互不替代 |

### 详情2 配色与其他视觉职责

- 逐项核对[能力索引](../style/Mixin设计.md#mixin-能力索引)。旧简写附带的重置行为须有实际用途才能保留。比较带背景图的宿主，纯着色应保留图层。确需清除图层时要验证重置生效。渐变、图像和材质分别核对，不能直接塞进 `paint.bg`。
- 对照 Grid 和 Label 的竖排尺寸、布局容器的逻辑间距、焦点轮廓与偏移。现有 Mixin 表达不完整时，先从真实需求判断是否应补齐通用能力。不能为单个组件增加专用预设，也不能仅凭现有参数表把缺口归给普通 CSS。
- 现有 Mixin 能处理的部分必须走它。保留底层控制时，实施记录说明对应条件、需要的效果及替代写法失效的证据。无对应职责的原生属性可按用途归类记录。

## 执行链路与输出

同一组件部分的 Mixin 和普通 CSS 共同登记。实例配置通过原有控制点覆盖或撤销当前实例的值，其他实例不受影响。

```mermaid
flowchart LR
  M[Mixin 返回的声明] --> R[rules 登记]
  C[保留的普通 CSS 声明] --> R
  R --> V[编译器解析每项属性值]
  V -->|固定值或表达式| P[使用处的属性声明]
  V -->|Atom| A[在使用处展开条件] --> P
  V -->|Token| T[在定义地址发布 CSS 变量]
  V -->|Token 引用| P
  P --> S[挂载样式]
  T --> S
  S --> B[浏览器按状态和层叠计算样式]
  I[实例配置] -->|Token.set| O[设置或撤销当前实例的变量覆盖]
  O --> B
```

| 接收方 | 交付结果 |
| --- | --- |
| 组件作者 | 从 Mixin 读出整体效果，从局部值读出条件，从具名 Token 找到修改入口 |
| 组件使用者 | 已有公开变量、主题引用和实例配置继续有效，交互与布局满足原用途 |
| 验收者 | 两项审查覆盖同一份声明清单，能追到处理决定、保留依据和验证结果 |

## 施工步骤

1. **建立对照。** 获准后运行文档检查，按现状重新盘点。追查生成器、返回 Token 的辅助函数、展开对象、Key 条目及 CSS 变量名的引用。记录正常、状态切换与覆盖后的基线。找不到原用途时暂停对应替换。
2. **用 Select 验证两项决定。** 按表对照控件、面板和选项的源码、编译结果与浏览器计算样式。若变量身份丢失、状态地址错误或焦点反馈变化，修正后再推广同类写法。
3. **按职责完成全量迁移。** 先复用已有能力，再补经验证的通用缺口，随后迁移所有相关调用和示例。生成器返回的必要 Token 在正确作用域独立声明，未使用的分支不额外创建变量。检查 Button 加载光标和菜单项禁用状态，防止默认反馈覆盖定制。旧变量无消费者且没有公开契约后方可退出。
4. **更新 Architecture。** 按实际实现更新根文档的样式入口、领域架构中的 Mixin 分工和变量发布链路。已在工作区同步的内容核实后沿用。新增或调整的 Mixin 同步公开注释、能力索引和使用示例。
5. **整体验收。** 按下列要求验证，在[实施详情](../how-to-apply-plan.md#落地前提)中记录差异、例外和证据。检查失败时停止对应交付。

```sh
bun run scriptkit:check-plan-doc "docs/plans/261226_组件样式的内联Token清理与Mixin职责接管.md"
```

## 验收要求

- **值的身份。** 使用处没有内联创建的 Token，包含生成器及间接写法。仅把所有调用移成 `const` 而没有判断必要性，或用 Atom 替换仍被引用、覆盖的变量，都不通过。
- **视觉职责。** 每项剩余普通 CSS 都有归属依据。只改排序、仍用原始 CSS 表达已有 Mixin 掌管的效果，或让 Mixin 变成任意 CSS 的透传对象，都不通过。
- **实际效果。** 对照 Select 表中的状态，验证主题切换、两个实例分别覆盖再撤销、背景图保留与必要重置、竖排收缩和浮层反馈。编译输出允许减少无用变量，任何可观察差异都须能回到已确认的用途。运行 ScriptKit 命名、TSDoc、复杂度检查，以及类型检查、构建、单元和浏览器测试。
- **Architecture 验收。** 核对两份架构文档与实际目录、文件职责、依赖关系和执行链路一致。从根文档的样式入口追到领域文档的状态展开、变量发布和实例覆盖。

## 分工与审查结论

依[仓库入口](../../Agents.md)、[共享入口](../../../ai-rules/AGENTS.md)、[任务分工](../../../ai-rules/rules/Agent-任务分工.md)与 [Crew 交接](../../../ai-rules/rules/Agent-Crew-业务军队/规则.md#交清任务后由执行团队推进)，获准后由独立实施者完成迁移和回归，验收者按[样式文件写法](../style/样式文件写法.md#mixin-接管的视觉职责)核查实际使用，负责人亲验。

**审查结论。** 初次检查混用了提交基线和工作区路径，复核后已区分。两项审查共用一份范围，各自有独立的失败条件。尚未验证哪些旧简写确需重置、哪些变量有独立消费者。实施时按证据逐项确定。若需要改变公开契约或重划 Mixin 的职责，暂停受影响部分并提交裁决。本轮只完成规划。
