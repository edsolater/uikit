# Kit 通用 Controller 与字段按需启用

**状态：已实施并通过验证。** 稳定契约见 [Kit 实例上下文与 Controller 的共同契约](../guide/组件Props与Controller状态.md#kit-实例上下文与-controller-的共同契约)，验收证据见[实施详情](../../agents/运行方案/261203_Kit通用Controller与字段按需启用_实施详情.md)。本 Plan 覆盖[全局图](#规划全局图)中的整个链路，从 Kit 创建实例和可访问的 Controller 开始，到后代查找、晚读晚写与 Field 使用验收结束。

## 想要的使用方式

普通字段只写标题和控件。`Field` 负责共同 ID 与默认排版，适配 UIKit 协议的控件从祖先 Field 自动取得 ID。

```tsx
<Field label="联系人">
  <Input />
</Field>
```

需要明确接线时，函数式 `children` 解构当前 Field 的 Controller。参数采用 Kit 的通用契约，未接入 UIKit 上下文的控件也可以通过这个入口取得关联 ID。

```tsx
<Field label="联系人">
  {({ id }) => <Input id={id} />}
</Field>
```

独立的后代组件也能调用 `useController(Field)` 找到最近的 Field 实例。`ref`、函数式 `children` 与 Context 拿到同一个稳定对象。只保存、传递或查到这个对象，不开启字段控制。调用 `controller.props('value')` 时才取得该字段的控制视图。Field 已为标签关联生成的 `id` 可直接读出，无需先准备 Props 控制。

用户确定的是 **所有 Kit 默认提供实例 Context，`controller` 是它的具名直接属性，字段控制按需启用**。Controller 采用普通对象，组件通过 `exposeController` 提供自己的业务成员，按字段控制由 `props(key)` 承担。空对象实验只测量常驻入口成本。

## 规划全局图

```mermaid
flowchart TD
  A[Kit 创建实例] --> B[Kit Context 持有稳定的 controller]
  B --> C[ref 与函数式 children 直接交付 / useController 从 Context 读取]
  C --> D{调用方怎样使用}
  D -->|仅取得或转交| E[保持轻量入口]
  D -->|读取已存在的业务成员| F[返回本实例成员]
  D -->|按键取得字段控制| G[取得该字段的稳定视图]
  G --> H[写入本实例字段]
  H --> I[已挂载组件与已取得的 Source 响应]
  F --> J[Field 复用同一个有效 ID]
```

## 职责与实现方向

| 载体 | 现状 | 目标职责 |
| --- | --- | --- |
| [Kit 创建入口](../../src/components/tools/kit/kit.ts) | 创建时根据 `ref` 或通用函数子内容选择 Props 控制路径 | 每个实例持有一个 Controller。`exposeController` 填充业务成员，组件原有的 `ref` 交付时序与函数子内容协议继续成立。判断子内容是否为通用回调，仅用于决定如何调用它 |
| [KitContext](../../src/components/tools/kit/kitContext.tsx) | 手工提供具名祖先数据，以 App 根隔离 | Kit 自动提供带组件定义身份与直接成员 `controller` 的实例上下文。`useKitContext(Component)` 返回最近的同定义实例上下文。`useController(Component)` 等价于读取 `useKitContext(Component)?.controller`。自定义数据仍归 `payloads`，保留已有按名称和 payload 属性查询 |
| [Props 准备](../../src/components/tools/kit/prepareComponentProps.ts)与[字段协议](../../src/components/tools/propDefinition.ts) | 启用控制后才接入控制视图，部分字段已按需准备 | 普通渲染和 Controller 汇入同一份字段来源。沿用已有字段协议、声明合并和作用域清理，按键准备控制视图与本地写入能力 |
| [Controller 集合](../../src/components/tools/kit/controllerRegistry.ts) | 批量入口枚举受控实例 | 本 Plan 保留现有可观察的枚举范围和卸载行为。原有 `ref`、通用函数子内容的实例登记与输入控制解耦。Context 查找和取得壳不扩大集合，`controllers.style` 保持独立 |
| [Field](../../src/components/kits/Field/Field.tsx)与原 FormField | Field 回调传字符串 ID，FormField 提供上下文和紧密布局 | Field 接管字段身份与默认排列，语义标题和单控件共享一份有效 ID。迁移调用方后删除 FormField 和旧上下文入口，保留正常的标题自定义场景。Loop 的条目工厂继续接收条目 |

**先稳定来源，再延迟写端。** 推荐在字段层沿用逐层声明的读取链。核心第一次消费可跟踪字段时，它取得的值视图或 Source 就能观察本实例将来的覆盖。首次通过 Controller 查询该字段时复用这条路径，写入才改变本实例贡献。这样已经交给 Piv 或下层 Kit 的 Source 仍然响应，无需重跑核心、换 Props 对象或回放回调。当前的快速路径与受控路径在来源选择、缺省分组及补充来源连接上有不同，单纯把 `createPropsController()` 放进 getter 无法证明晚写能接通。实现时比较统一字段记录与在既有读取路径登记覆盖依赖的成本，先用晚写用例取舍，避免引入第二份声明图。

初始时仍按原字段约定区分 Source、跟踪当前值、不跟踪当前值和原样透传。只允许上游提供的字段维持只读，缺席字段与缺省值规则维持原义。累加字段只替换本层直接贡献，其他来源仍参与，`shadowProps` 和 `is` 的写入沿现有合并链生效。首次读取来自事件或后代时，资源仍归 Controller 所属的 Kit 实例。

**先提供作用域，再创建可能消费它的子内容。** Context 采用组件定义身份进行运行时匹配，并从定义推导返回类型。同名异定义不得串线，嵌套同类取最近的。根仍隔离兄弟及嵌套 UIKitRoot。独立使用 Kit 无需新增外层包装要求，同时要核对现有公共 `KitContext` 缺根行为。原型里强制开启控制后，普通 JSX 后代从原包裹位置查不到祖先，第一阶段须把探针放在真实后代中，确认 Props 归一与子树创建时机。若独立 Kit 需要改变现有公共缺根契约，先裁决该变化再接入。

Field 的 `id` 沿用 FormField 的字段身份用途，由同一值驱动标题关联、控件节点和 Controller 成员。迁移时盘点旧 Field 的容器 `id` 用法并区分其目的。适配控件和 Label 通过通用查找协作，第三方控件使用函数取得 ID。保留 FormField 支持的 JSX 组合与自定义 Label 场景。用户已确定直接移除 FormField，不保留别名。其他消费者项目的实际改动另行授权。

## 实施及验收顺序

1. **验证交付与作用域。** 用真实后代验证普通 JSX 和函数子内容都能查到祖先。核对最近同类、同名不同定义、泛型公开入口、跨根隔离和独立 Kit。验证 Kit 无需显式开通，`ref`、子内容、`useKitContext(Component)?.controller` 和 `useController(Component)` 交付同一对象，自定义 `payloads` 查询继续成立。只查到或保存 Controller 时，字段控制保持未启用。找不到指定祖先时，拟返回 `undefined`，由使用方表达是否必须存在。
2. **验证已挂载后的首次写入。** 以 Input 先读取 `value` 并转交真实输入节点为用例。之后分别从保存的 `ref` 和后代的 Context 首次查询该字段并写入。检查原 DOM 节点立即显示新值，重复查询取得同一字段视图，组件本体与兄弟字段不被重建。再核对跟踪值、缺省、只读、累加贡献、补充来源及卸载清理。旧路径只在统一路径经这些验收后移除。
3. **用 Field 验收并完成替换。** 验证普通 JSX、解构 `{ id }` 的原生控件、自定义 Label、显式 ID、嵌套 Field 及多个同名字段。点击标签只聚焦对应控件，说明和错误文字继续由调用方自由组合，默认间距留在 Field。迁移 UIKit 内部的调用、示例、测试、说明和出口后，确认 FormField 以及旧字段 Context 不再参与运行。
4. **验证使用体感。** 对照当前版本、只包 Context、默认提供空壳、实际按读控制。分别测普通真实页面的打开和输入交互，以及 500 字段的压力场景。记录无人读取时的挂载与堆占用、首次查取/写入的延迟和实际输入响应。小幅开销可以接受，前提是正常使用没有可感知的卡顿。压力数据用来定位开销，不单独作为否决依据。

如果只取得 Controller 就提前启动全部字段控制，或晚写无法更新既有消费端，不能用提早启用来宣告通过，应返回字段来源设计。普通页面出现可感知卡顿时先定位 Context、字段接入和首次写入各自的贡献。若实现需要改变实例集合范围、既有 Context 缺根行为或字段写权限，先记录具体影响，再决定相关步骤。

## 已知证据与未验证项

临时生产构建中，500 个字段只包 Context 时，回收后 JavaScript 堆约多 2.7 MB。每个实例再放一个 `{}`，额外约 110 KB，挂载差值处于波动内。另一次实验强制启用全部现有控制，500 字段在仅包 Context 的基础上多约 104 ms 挂载与 31 MB 堆。两种实验分别测的是常驻入口和现役全量启用，都没有证明按需晚写可行。本 Plan 首要原型验证的是 **已交付来源怎样接通后来发生的第一次写入**，以及正常子树能否取得提供者。

按 [UIKit Plan 撰写契约](../how-to-write-plan.md)、[AI Rules 入口](../../../ai-rules/AGENTS.md)与[任务分工](../../../ai-rules/rules/Agent-任务分工.md)执行。[处理需求](../../../ai-rules/rules/Agent-处理需求.md)用于把已有实测与待验证的实现区分开，[第一性原理](../../../ai-rules/rules/Code-第一性原理.md)用于检验新增的字段接入是否必要。[Kit 公约](../guide/Kit公约.md)约束字段默认职责，[JSX 与 State 的简洁写法](../guide/JSX与State的简洁写法.md)约束 Source 的交接和读取位置。

独立审查检查范围、现役契约和反例。初审未发现阻断项，建议明确实施依据，并保持业务示例使用用户指定的写法。未来执行者先交付作用域与晚写证据，再迁移 Field。审阅通过表明方案可供评议，运行时可行性由阶段验收确认。
