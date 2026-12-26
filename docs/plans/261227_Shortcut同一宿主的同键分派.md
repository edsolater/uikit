# Shortcut 同一宿主的同键分派

保存按钮把 Ctrl+S 交给当前保存动作。若页面还显式提供了一个备用保存动作，两个插件都能匹配同一次按键，谁来处理？

```tsx
<Button
  onClick={save}
  use={props => [
    shortcut({ key: 'ctrl+s', action: props.onClick }),
    shortcut({ key: 'Ctrl+S', action: saveDraft }),
  ]}
>
  保存
</Button>
```

**已获实施授权。** 按数组声明顺序尝试，首个处理成功的动作结束本次快捷键分派。只有显式声明第二项才有备用动作。这个优先级是本次建议，用户已经确定的是显式配置、动作就绪后才注册、更新后跟随当前值。

本文负责[全局图](#全局图)中从同一宿主接收多条绑定到交付按键结果的区段。[use 函数共享最终 Props 与快捷键动作更新](261227_use函数共享最终Props与快捷键动作更新.md)已在 `eb1e212c` 交付共享来源和单项更新，并完成原阶段验证。[Menu 操作分组与行内提示](261226_Menu操作分组与行内提示.md)负责提示展示。本文独立验证多项组合以及单项行为是否保持。

## 全局图

```mermaid
flowchart TD
  A[业务显式指定 key 和 action] --> B[shortcut 交给 keyboard]
  P[use 共享最终 Props] -->|动作来源| B
  A -->|可选的键名提示| M[MenuItem 只展示]
  K[keyboard 的 shortcuts] --> C[各实例维护当前方案]
  B --> C
  E[宿主收到 keydown] --> D[依次检查各声明的当前方案]
  C --> D
  D -->|已处理| H[阻止默认行为，后续键盘插件跳过]
  D -->|全部未处理| N[保留浏览器默认行为]
  P -->|普通点击| I[原点击链独立执行]
```

## 为什么选这个问题

[现有测试](../../src/components/plugins/kits/keyboard/keyboard.browser.test.tsx)把 Ctrl+S 与 Esc 放在同一数组中，验证了不同键可以共存。它没有证明同键相遇时的顺序，尤其是第一项被替换之后。

[keyboard](../../src/components/plugins/kits/keyboard/keyboard.ts) 每次配置都产生自己的监听声明。多个插件共用键名解析和处理代码，各自拥有按键表。[Dode](../../src/components/Piv/Dode.tsx) 按声明身份保留监听。替换第一项时，新监听可能排在保留下来的第二项之后。这个风险须用浏览器验证，当前没有认定它已经发生。

优先沿用现有的同步取消机制。它能让不同插件各自判断当前动作，也允许前项主动放行。把数组合成一个键名表会丢掉可回退的前后关系。全局注册表会让无关宿主也参与本地按键的管理。

## 分派结果

以下假定宿主自身聚焦，收到可取消的普通按键，业务动作没有自行取消事件。

| 首项 | 后项 | 实际调用顺序 | 浏览器默认行为 |
| --- | --- | --- | --- |
| 当前保存动作 A 可用 | 草稿可用 | 仅 A | 阻止 |
| 来源从 A 更新到 B | 草稿可用 | 仅 B | 阻止 |
| 未就绪、清空或没有可调用动作 | 草稿可用 | 仅草稿 | 阻止 |
| 同步返回 false | 草稿可用 | 先尝试首项，再执行草稿 | 阻止 |
| 不可用或返回 false | 不可用或返回 false | 仅尝试可用项 | 保留 |
| 同位置的新动作已就绪且未返回 false | 草稿可用 | 仅新动作，旧来源晚到无效 | 阻止 |

**一次按键至多一个动作报告处理成功。** 返回 `false` 表示放行，前项可能已经被调用。业务动作自行取消事件时，后续插件尊重 `defaultPrevented`。不等待异步返回值，不补发等待期间的按键。没有备用动作时保持单项行为。普通点击仍只走点击链，不自动触发备用动作。

### 三种容易混淆的顺序

- **同一 use 数组中的独立插件**按递归展开顺序尝试。函数、预配置结果和嵌套数组遵守同一规则。动作先后就绪不改变位置。独立的 `keyboard` 与 `shortcut` 混排也按此规则。不同声明层继续沿用已有 Piv 合并顺序。
- **同一份 shortcuts 表**沿用 `bindKeys` 的写入规则。多个表达式归一到同一键时，最后写入的条目占该键。直接传入 `undefined` 会跳过该项，已写入的动态来源随后清空则不会恢复被覆盖的条目。需要回退时显式配置独立插件。
- **同一个 keyboard 实例的临时方案**只查栈顶，未命中不能穿透到本实例的基础方案。其他独立插件照常参与分派。需要整体切换的动作放在同一个开启栈的实例中。

## 改动前结构

```text
src/components/tools/propsDeclaration/plugins.ts【文件】createUseScope 展开数组并按位置管理配置
src/components/Piv/plugin/mergePivProps.ts【文件】pivPropAccumulation 累加各层 on 声明
src/components/Piv/Dode.tsx【文件】bindDodeEvents 按身份接入和清理监听
src/components/Piv/on/event-listeners.ts【文件】consumeEventListeners 把声明绑定到实际节点
src/components/plugins/kits/keyboard/keyboard.ts【文件】shortcut 委托 keyboard，按当前方案匹配并同步取消事件
src/components/plugins/kits/keyboard/keyboard.browser.test.tsx【文件】覆盖单项更新、不同键组合和临时方案
docs/reference/Plugin.md【文件】介绍单个快捷键和按键方案
Architecture.md【文件】记录宿主与键盘插件的调用关系
```

## 目标结构

```text
src/components/tools/propsDeclaration/plugins.ts【保留，文件】交付位置稳定的配置和同一份 Props Promise 代理
src/components/Piv/plugin/mergePivProps.ts【保留，文件】保留现有 on 累加语义
src/components/Piv/Dode.tsx【保留，文件】保持普通监听的身份和生命周期
src/components/Piv/on/event-listeners.ts【保留，文件】保留原生事件和解绑方式
src/components/plugins/kits/keyboard/keyboard.ts【更新，文件】说明独立绑定的放行规则，按验证结果决定是否需要调整分派
src/components/plugins/kits/keyboard/keyboard.browser.test.tsx【更新，文件】记录每次按键的调用顺序、次数及取消结果
docs/reference/Plugin.md【更新，文件】用同键示例区分独立插件、同表覆盖和栈顶替换
Architecture.md【更新，文件】补充独立键盘实例的职责与宿主监听的调用关系
```

## 施工步骤

施工前核对结构。

```sh
bun run scriptkit:check-plan-doc "docs/plans/261227_Shortcut同一宿主的同键分派.md"
```

1. **先验证现状。** 用 Bun 启动现有 TypeScript 浏览器测试，在同一按钮分别更换动作值和第一项配置，保留第二项身份。逐次记录动作名、调用次数与 `defaultPrevented`。交换两项、改变兑现先后、将第二项改为独立 keyboard，确认顺序究竟由什么决定。
2. **按证据选择最小改动。** 若全部符合表格，保留现有运行时代码，只补契约、示例和回归测试。若单项替换导致顺序漂移，先定位到配置、监听或键盘分派。仅在键盘领域能保持声明顺序且不影响其他监听时修正。若必须改变通用事件语义、重挂无关监听或增加宿主级协调机制，停在复现用例，回到本 Plan 补充设计并复审。不能让业务手写判断、重复注册或改数组顺序规避。
3. **更新 Architecture。** 按实际实现核对并更新根架构的键盘插件段落，明确配置交接、监听归属、处理成功后的取消和销毁。同步核对 Plugin 参考及声明注释中的示例。

## 验收要求

- **组合结果。** 在真实 Button 和直接 Piv 上按表核对。覆盖别名、大小写、修饰键顺序、外加修饰键不匹配、同表覆盖、临时栈弹出恢复、两个实例互不影响。异步失败保留原错误，旧动作失效。卸载后不响应，旧请求晚到不能恢复绑定。若只有首次挂载通过，验收失败。
- **单项回归。** `props` 是共享的 Promise 代理，配置时只传递来源。验证普通函数直接可用，来源待决不拦截，替换后点击与按键分别调用当前函数一次。保留普通 `invoke`，不把快捷键配置藏进业务回调。监听描述和数组仅按原点击协议处理。组合输入、已取消事件和子控件按键保持原行为。
- **成本与隔离。** 动作更新不重建配置，不重复挂监听。无关的一次性监听不能因替换快捷键而复活。运行类型检查、单元及浏览器回归。示例使用公开入口，观察调用顺序和浏览器行为，不能只查内部表。
- **Architecture 验收。** 按实际目录、文件职责、依赖关系和执行链路，逐项核实根架构记录的 use 展开、Piv 到 Dode 的交接、shortcut 对 keyboard 的依赖、各实例的栈与事件取消顺序。若新增职责或文件，先补全目标结构和对应架构记录。

保留 `ShortcutKey = KeyboardKey`、`keyboard({ shortcuts })` 与 `shortcut({ key, action })`。不扩展全局或子树快捷键、动态键名、Menu、Controller、FNKit 或业务项目。不自动模拟鼠标点击。

## 分工与审阅结论

按 [UIKit 入口](../../AGENTS.md)、[AI Rules 入口](../../../ai-rules/AGENTS.md)、[任务分工](../../../ai-rules/rules/Agent-Crew-业务军队/规则.md#交清任务后由执行团队推进)和 [Plan 撰写契约](../how-to-write-plan.md)划定范围。获得实施授权后由独立执行者按[落地契约](../how-to-apply-plan.md)交付复现、必要改动和证据。负责人按[代码修改验收](../../../ai-rules/rules/Code-代码修改验收.md)复核真实宿主行为。

**审阅结论。** 初审发现替换场景缺少就绪条件，已补明，同时区分同表中跳过空值与动态来源清空。单项动作更新已交付。新增价值在于同键组合时能预测哪个动作会执行。用户已授权按本计划实施，首项等待时允许显式备用动作接手。配置替换后的监听次序仍未验证。
