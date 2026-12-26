# use 函数共享最终 Props 与快捷键动作更新

保存按钮已有一个普通业务动作。让点击和 Ctrl+S 始终执行同一个当前动作，快捷键和动作的对应关系直接写在宿主上。

```tsx
<Button
  onClick={save}
  use={(props) => shortcut({ key: 'ctrl+s', action: props.onClick })}
>
  保存
</Button>
```

**审阅稿，尚未实施。** 本文负责[全局图](#全局图)从接收函数与数组到按键同步执行的完整区段。[Props 声明公共解析与逐层消费](261117_Props声明公共解析与逐层消费.md)提供现有层间交接规则。[Menu 操作分组与行内提示](261226_Menu操作分组与行内提示.md)继续负责展示。本文独立验收输入解析、动作注册和真实宿主交互。

## 全局图

```mermaid
flowchart TD
  A[宿主声明 use] --> B{逐项展开}
  B -->|已配置| C[接入 Plugin 声明]
  B -->|函数，计划新增| D[传入实例共享的 Props 引用]
  D -->|返回单项或数组| B
  C --> E[合并直接声明、Plugin 和 shadowProps]
  E --> F[Kit 或直接 Piv 的本层最终视图]
  F -->|计划新增，接回同一引用| G[字段 Source 持续交付当前动作]
  F --> H[按钮按原协议处理点击]
  G -->|就绪或更新| I[keyboard 注册或替换动作]
  G -->|未就绪或清空| J[无有效绑定，保留默认行为]
  I -->|宿主自身聚焦并命中| K[按键同步执行当前动作]
  H --> L[点击执行同一个业务动作]
```

## 对调用者的承诺

用户明确要求“数组级别的 function 它应该都可以支持”，并确认同一实例的最终 Props 共享。以下四种写法遵守同一条展开规则。示例中的保存和另存动作都可独立调用。

```tsx
use={p => shortcut({ key: 'ctrl+s', action: p.onClick })}

use={p => [
  shortcut({ key: 'ctrl+s', action: p.onClick }),
  shortcut({ key: 'ctrl+shift+s', action: saveAs }),
]}

use={[plugin_, p => shortcut({ key: 'ctrl+s', action: p.onClick })]}

use={[plugin_, p => [
  shortcut({ key: 'ctrl+s', action: p.onClick }),
  shortcut({ key: 'ctrl+shift+s', action: saveAs }),
]]}
```

- **输入。** 保留外层 Source 和缺省值。配置结果、接收 Props 的同步函数、只读数组可递归组合。先取外层来源，再按从左到右的顺序展开函数返回值及数组。叶项仍由 `readPlugin` 校验。函数可以返回函数，最终必须产生有限的有效声明。异步等待不能决定首次声明的形状。
- **身份。** 同一实例的直接 `use`、数组、`shadowProps` 和嵌套 Plugin 声明中的配置函数拿到严格相等的根对象。另一个组件实例独立创建。已由上层展开的条目下传时不再执行。只有遇到函数才建立共享引用，字段对象是否严格相等不作为新契约。
- **最终值。** 配置函数可提前引用本层任意公开 Props，包括由后面条目提供的值。读取不认领字段。沿用直接声明优先、补充层中 Plugin 优先于 shadowProps、数组后项优先及原有累加规则。首次确定位置与字段，后续同位置更新值。使用方无须复制 Props、手写 getter 或为 onClick 加特殊分支。
- **配置次数。** 每个声明位置的一次配置只构建一次。重连补充层和动作变化不重跑配置。同一函数明确放在两个位置得到两份配置。外层来源确实替换某一配置时，交接该位置并释放旧作用域。不得按函数身份跨位置或跨实例复用。
- **能力边界。** 解析前能传递字段和嵌套路径。同步判真假、比较、枚举、展开数组、调用尚未就绪的函数都不保证成立。应由接受 Source 的消费者在就绪后取得真实值。不能让配置函数先求出自己将贡献的字段，再决定是否提供该字段。自引用和互相依赖都不能靠反复执行配置求解。

## 为什么要在来源就绪后注册

用户指出“Action 这个 Promise 能够解出来了……才会注册”，并且动作更新后不能固定在首次注册的函数。需要分别解决首次接入和持续更新。

[FNKit 的 toPromiseResultProxy](../../../fnkit/src/structure-promise-result-proxy.ts) 在提交 `40256c4` 后可沿同一路径再次取当前值。它不会主动发送更新。[Foundation 的 readPromise](../../src/foundation/createState/promise-like.ts) 对同一个 PromiseLike 复用读结果。只反复 await 能读到新值，无法证明已注册的动作能跟随变化。

**选用一份共享的最终视图，以 Foundation 的字段 Source 交付变化。** 优先验证 FNKit 代理能否只承担根视图就绪，再由 Foundation 在响应式读取中访问真实视图的字段。不要先把每个字段兑现成快照。若根就绪仅需一次同步交接，直接用现有 [State 与字段节点](../../src/foundation/createState/SPEC.md) 承接，省去重复代理。让实际机制验证决定是否保留 FNKit 这一层。两条路径都须支持字段来源整体替换、原来源内部更新和缺值恢复。

State 自有成员与业务字段可能同名，例如 `set`。共享入口须按 Props 键取值，不能把 State 方法交给 Plugin。只提供借读能力，不开放对宿主的写入。不能为此改变普通 Promise 的缓存语义、增加轮询或要求业务额外转接。

## 改动前结构

```text
src/components/Piv/Piv.tsx【文件】PivProps.use 接收已配置的单项或一维数组
src/components/tools/kit/kit.ts【文件】KitCommonProps 从 Piv 继承 use
src/components/tools/kit/createKitProps.ts【文件】归一输入、连接受控补充层，再包装消费视图
src/components/tools/propsDeclaration/plugins.ts【文件】collectPluginDeclarations 逐项调用 readPlugin
src/components/tools/propsDeclaration/shadowProps.ts【文件】createDeclarationSources 登记来源，readTerminalProps 负责终端消费
src/foundation/createState/【目录】维护 State、字段读取和 Promise 结果复用
src/components/plugins/kits/keyboard/keyboard.ts【文件】shortcut 把 action 交给 keyboard，bindKeys 配置时固定函数
Architecture.md【文件】记录已配置 Plugin 的逐层接入和节点绑定
```

## 目标结构

```text
src/components/Piv/Piv.tsx【更新，文件】PivProps.use 接入统一输入，直接 Piv 交付本层最终字段
src/components/tools/kit/kit.ts【更新，文件】Kit 的 use 结合宿主业务字段提供上下文提示
src/components/tools/kit/createKitProps.ts【更新，文件】createKitProps 在补充层重连后接回非消费视图
src/components/tools/propsDeclaration/plugins.ts【更新，文件】collectPluginDeclarations 展开函数及数组，沿用 readPlugin 校验
src/components/tools/propsDeclaration/shadowProps.ts【更新，文件】PropsDeclarationInput 复用同一契约，声明层拥有实例引用、位置和非消费读取 [1]
src/foundation/createState/【复用，目录】跟踪字段和当前来源，沿用既有就绪、错误及清理语义
src/components/plugins/kits/keyboard/keyboard.ts【更新，文件】shortcut 接受动作来源，keyboard 管理有效绑定和同步分派 [2]
docs/reference/Plugin.md【更新，文件】展示四种 use 形式及动作就绪条件
docs/guide/组件Props与Controller状态.md【更新，文件】说明共享借读、固定字段和持续更新
Architecture.md【更新，文件】记录 Kit 与 Piv 的接回时机、来源归属、Plugin 构建和动作生命周期
```

[1 共享引用](#详情1-共享引用) · [2 动作注册](#详情2-动作注册)

## 结构详情

### 详情1 共享引用

**运行顺序**由 [shadowProps.ts](../../src/components/tools/propsDeclaration/shadowProps.ts) 统筹。现有 `createDeclarationSources` 在收集时已经读取 use，`connectSupplementalProps` 还可能重新建图。共享引用和配置的生命期必须覆盖两次收集。基础设施只读最终可见字段，保留原组件与下层的消费权。

1. 展开首个函数时取得本实例引用。函数同步返回配置，原位置收集其声明。普通配置沿用已有入口。
2. Kit 在样式归一、缺省及受控输入接回之后，借读 `propViews.props`。直接 Piv 在终端来源齐备后交付相同合并语义的非消费读取，不能直接借用会认领上游的终端 getter。
3. 字段消费者跟踪当前来源。更新时只切换值与订阅。组件卸载或配置替换后终止原来的观察，旧异步结果不得重新生效。

类型优先保证示例能直接通过检查，并提示宿主已知字段。不追求所有泛型完美推断。只在 use 入口解释配置函数，保持其他接收 `PluginInput` 的工具及 `readPlugin` 原有校验。

### 详情2 动作注册

**输出交给现有 keyboard。** 保留两个 Plugin、`ShortcutKey = KeyboardKey`、`keyboard({ shortcuts })` 和临时方案栈。按键表达式仍在配置时明确给出。动作输入按 `Source<KeyboardAction | undefined>` 的方向设计。稳定的是宿主监听和键名解析，每条有效绑定随真实函数就绪、替换或撤销。动作变化不能重建整套按键方案或让基础绑定穿透临时方案。

| 当前输入 | 快捷键结果 |
| --- | --- |
| 尚未就绪、清空或失效 | 没有可执行的旧动作，不拦截默认行为。错误按 Foundation 现有协议传播 |
| 可共享的普通函数 | 宿主自身聚焦且匹配时同步执行一次。返回 false 保留默认行为 |
| 之后换成另一个函数 | 下一次命中只执行新函数。普通点击仍走原来的点击链 |
| 点击监听描述对象或监听数组 | 保留原点击协议，不自动转换成键盘动作，不拦截按键 |

Button 的 [onClick](../../src/components/kits/Button/Button.prop.ts) 值域比键盘动作宽。若精确映射会拒绝目标写法，允许在 `use` 的借读视图保留字段名提示、放宽字段来源的值类型。动作消费处只接入就绪的单个函数。普通配置仍检查动作类型，调用处无需断言或包装。若四种示例仍被拒绝，停止交付。

目标示例中的 save 是不依赖鼠标参数的普通动作。运行时无法从函数判断它需要哪种事件。依赖鼠标事件、监听清理或取消协议的处理器需显式指定独立的键盘动作。不能模拟点击或把键盘事件冒充鼠标事件。数组本身仍可作为其他 Plugin 的数据来源。普通 `invoke` 继续可用，`MenuItem.shortcut` 只展示。当前不扩展 Controller、Menu、全局快捷键或动态键名。

## 实施顺序与停止条件

| 阶段 | 交付与直接验证 | 不通过时停在哪里 |
| --- | --- | --- |
| 1 验证来源交接 | 在同一宿主和相同更新序列下，对比直接 State 与先保存后接回的字段。只交付一次引用，观察消费者从未就绪到 A、B、清空和恢复。替换上层对象、数组及同名字段，核对实际加载的 FNKit 版本 | 需要轮询、重复 await、重建 Plugin 或丢失字段时，停在接入前。两种路径都失败时回到本计划重新裁决 |
| 2 接通声明链 | 覆盖四种写法、直接 Piv、Kit、shadowProps 与嵌套 use。用同一字段的不同来源检查优先级、累加与下传。统计配置次数和共享对象身份 | 重连导致重复构建、跨实例共享、借读抢占字段或循环等待时停止，不进入键盘接入 |
| 3 接通快捷键 | 用真实按钮验证动作注册、切换和清理。保留现有 keyboard 浏览器测试，增加点击与按键共用动作的场景 | 仍触发旧动作、误拦截、重复执行或异步判断 false 时不交付 |
| 4 更新 Architecture | 实现稳定后更新根 Architecture.md 及上列两篇使用文档，按实际文件与职责变化核对新增的领域记录 | 架构与真实调用链不符时修正文档再验收 |

## 最终验收

- **声明与类型。** 四种调用和普通配置都通过类型检查。用嵌套数组和函数返回函数验证递归展开顺序。用非 onClick 字段、稍后提供的 Plugin 声明、数组替换与冲突字段验证通用性。重连、同位置替换和两个实例各自符合配置次数及清理约定。
- **事件。** 浏览器验证宿主自身与子控件聚焦、组合输入、已取消事件、临时方案覆盖及恢复。动作从 A 换成 B 后分别点击和按键，各执行 B 一次。未就绪、清空、返回 false 时检查 `defaultPrevented`。卸载、旧异步来源晚到、来源失败均不能留下有效旧绑定。
- **成本。** 确认普通配置不创建共享代理，动作变化不重建配置或重复挂监听。若发现额外开销，以改前同一批宿主为基线，在相同环境预热、多轮交替测创建和更新，定位后复测。FNKit 微基准不能代替组件验收。
- **Architecture 验收。** 对照实际目录、公开类型、依赖和调用顺序，逐项核实根 `Architecture.md` 中的声明展开、两条最终视图接入路径、逐层消费、动作更新与销毁。核对使用文档示例和测试使用同一公开入口。

## 分工与审阅结论

按 [UIKit 入口](../../AGENTS.md)、[AI Rules 入口](../../../ai-rules/AGENTS.md)、[Plan 撰写契约](../how-to-write-plan.md)和 [Crew 交接](../../../ai-rules/rules/Agent-Crew-业务军队/规则.md#交清任务后由执行团队推进)执行。后续获得实施授权后，由独立执行者按[落地契约](../how-to-apply-plan.md)交付代码、测试、架构与实施证据。按[第一性原理](../../../ai-rules/rules/Code-第一性原理.md)检查新增机制的必要性，由负责人按[代码修改验收](../../../ai-rules/rules/Code-代码修改验收.md)亲验宿主行为。验证使用 Bun 与 TypeScript，框架依赖留在 Foundation 内。

**方向已明确，运行效果未验证。** 反查用户用例后，单独扩展数组类型、把首次兑现的函数固定进按键表、让业务包装回调，均不能满足要求。首个待验证点是借读最终字段后持续跟踪来源。本文仅供审阅，不授权修改实现、提交或发布。
