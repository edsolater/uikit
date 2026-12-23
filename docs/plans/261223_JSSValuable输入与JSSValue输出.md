# JSSValuable 输入与 JSSValue 输出

给组件的基础间距加上 4px，调用者可以直接传 Token、字符串或延迟读取的值。拿到的结果能继续参与计算，只有需要单独控制间距时才创建变量。

```ts
const gap = token('8px', { name: 'gap' })
const padded = add(gap, '4px')
const doubled = multiply(padded, 2)
const adjustable = token(padded)
```

本计划负责[全局图](#全局图)中从组件传入样式材料到公开函数返回、声明和编译器消费的类型契约。基线为 `9b1f13e1`。[变量与表达式分离](261223_Token变量与Expression表达式分离.md)已完成变量身份和编译流程调整。本轮沿用这些行为，独立验证新签名和原 CSS 结果。下游 CSSRoot、浏览器及实例绑定沿用原路径。

## 全局图

```mermaid
flowchart LR
  A[标量、延迟值、对象或缺值] --> B[JSSValuable 输入]
  B --> C[计算或组合]
  C --> D[JSSValue 对象]
  D --> B
  B --> E[样式声明]
  B --> F[显式创建 Token]
  F --> D
  F --> G[状态、修改与实例覆盖]
  G --> H[编译与实例写入]
  E --> H
  H --> I[浏览器应用样式或省略声明]
```

## 输入与结果

用户指定 `add(a: JSSValuable, b: JSSValuable): JSSValue`。按这个方向区分可接受的输入和实际构造的结果。以下是目标类型关系，调用时无需预先包装字符串。

```ts
export type JSSValuable =
  | string
  | number
  | undefined
  | JSSValue
  | (() => JSSValuable)
```

| 基线中的角色 | 目标 | 迁移依据 |
| --- | --- | --- |
| JSSValue | JSSValuable | 原有宽输入、延迟返回、可缺省字段和允许返回标量的回调都继续接受原集合 |
| JSSContent | JSSValue | 沿用至少具备依赖、输出或扫描编译能力之一的对象协议。空对象不合法 |
| Expression | 公共计算结果使用 JSSValue | 不再对外导出。纯组合只读取依赖和生成输出，内部按实际需要选用最简类型 |
| Token | Token | 可当作两层类型使用，保留变量身份、状态、修改、声明目标与实例覆盖 |

### 对象输出的边界

旧 `JSSContent` 允许仅有 `onFirstScan` 的资源对象。新 `JSSValue` 保证具备对象协议，允许没有 `toCSSString` 或输出 `undefined`。例如 CSS 函数定义提供资源，调用结果才输出函数调用文本。不能把所有资源改成必须输出字符串，也不能把任意函数都提前执行。

通用 JSSValue 的类型不保证可以直接调用 `.toCSSString()`。`color-mix.test.ts`、`oklch.test.ts` 必须保留不经编译读取字面量的用例。测试中用现有 `hasJSSContentOutput` 确认方法存在，缺失就失败，再直接调用并断言通道和权重的精确文本。编译输出另行核对。同步修正 `calc.ts`、`list.ts` 示例。禁止用非空断言、可选调用跳过断言或新增生产分支掩盖差异。

### 哪些接口保留更精确的类型

- `add`、`multiply`、`translateY`、列表、简写、CSS 函数调用和吸附结果返回 JSSValue。复用 `createJSSContent` 构造结果，保留 `isJSSContent` 对可调用内容的识别。函数名、上下文、解析器、协议、文件名和声明的 content 字段不随类型批量改名。
- `color('red')` 保持字面量，直接传 Token 保持原对象。颜色描述生成 JSSValue，显式变量配置返回 Token。联合输入保留覆盖全部可能结果的重载。颜色权重、通道、动画、字体和阴影各自保留结构，只迁移其中通用值字段。
- `modify` 回调接到已构造的 JSSValue，可返回 JSSValuable。`ExpressionModification` 描述修改操作，保留原操作名。状态回调的基础值仍可能是标量。Key 的 join 回调允许返回原始值。规则嵌套、TokenData、变量地址、声明目标及 `Token.set` 维持既有范围，不能因此给实例写入开放生产函数。
- `content.ts` 负责递归输入和对象协议。用户已确定对外通用样式值类型只有 `JSSValuable` 与 `JSSValue`，`Token` 继续作为专用变量类型。`Expression` 和 `JSSContent` 均不再作为独立类型导出，旧对象标注迁至 `JSSValue`。检查星号出口、`omit`、工厂、回调及其生成的声明。保留扩展函数和生命周期，不为内部实现预设额外类型。

## 改动前结构

```text
Architecture.md【文件】说明组件如何消费表达式与变量
docs/style/CSS使用.md【文件】说明组件的样式调用
docs/style/Token使用方法.md【文件】示范计算结果与独立变量
src/style-system/【目录】管理样式声明、值与编译
    architecture.md【文件】记录 JSSValue 输入和 Expression 输出
    docs/【目录】说明公开接口、扩展与行为
    index.ts【文件】从 content 聚合公开类型和函数
    content.ts【文件】区分联合输入、内容协议与纯表达式
    rule.ts【文件】声明接收旧联合类型和嵌套规则
    key-definition.ts【文件】自定义聚合返回旧联合类型
    operations/【目录】提供声明与修改入口
    token/【目录】处理定义、状态与实例材料
        core.ts【文件】以旧 JSSValue 作为 TokenInput
        core.test.ts【文件】经公共入口验证 Expression 和变量边界
    compiler/【目录】区分生产函数和可扫描对象
    css-function.ts【文件】区分函数定义与调用表达式
    pieces/【目录】提供组合工具、预设和混入
        functions/calc.ts【文件】算术工具返回 Expression
        functions/color.ts【文件】按直接值、颜色描述和配置重载
        functions/oklch.ts【文件】解析通道及配置
        functions/color-mix.ts【文件】拼合颜色与权重
        functions/factories/nearest.ts【文件】构造吸附函数
        functions/SPEC.md【文件】说明组合工具的输入与结果
        token-factory/【目录】组织序列、简写与动画资源
    test/【目录】覆盖编译、变量和组合行为
```

## 目标结构

```text
Architecture.md【更新，文件】说明组件调用样式入口时传入 JSSValuable、取得 JSSValue 和创建 Token 的职责
docs/style/CSS使用.md【更新，文件】用对象结果说明计算值的消费方式
docs/style/Token使用方法.md【更新，文件】演示同一结果直接参与计算与交给 token 的区别
src/style-system/【更新，目录】统一宽输入和对象输出的类型边界
    architecture.md【更新，文件】交代两层类型、资源和编译路径
    docs/【更新，目录】更新 API、Token 设计和行为说明中的类型与示例
    index.ts【保留，文件】通过原有星号导出取得新类型
    content.ts【更新，文件】定义递归输入并保留对象能力约束（声明=JSSValuable）
    rule.ts【更新，文件】让 RuleValue 保留 Rules 分支并接收宽输入
    key-definition.ts【更新，文件】允许 join 回调返回标量、对象、延迟值或缺值
    operations/【更新，目录】区分普通输入、变量目标与修改回调
    token/【更新，目录】迁移内部输入别名、对象引用与修改过程
        core.ts【更新，文件】将 TokenInput 指向 JSSValuable 并保留变量专属能力
        core.test.ts【更新，文件】从公共入口验证输入输出方向与变量负例
    compiler/【更新，目录】按新名称标注规则读取、节点访问和资源激活
    css-function.ts【更新，文件】让 CSSFunction 调用接收宽参数并返回对象
    pieces/【更新，目录】迁移通用参数并保留专用原料类型
        functions/calc.ts【更新，文件】给出宽参数与对象结果（声明=add）
        functions/color.ts【更新，文件】分别保留原类型、对象结果和变量结果
        functions/oklch.ts【更新，文件】区分通道计算与显式变量返回
        functions/color-mix.ts【更新，文件】保留加权项并以 JSSValue 返回混色结果
        functions/factories/nearest.ts【更新，文件】将返回的函数签名迁移到宽输入和对象输出
        functions/SPEC.md【更新，文件】说明工具的输出承诺和直接读取限制
        token-factory/【更新，目录】区分结构化原料、值字段与组合结果
    test/【更新，目录】迁移组合定义与依赖测试中的输入输出标注
```

## 执行链路与输出

1. 组件把基础间距和偏移传给 add。计算工具记录依赖与输出方法，保留延迟生产器和嵌套对象。声明接收结果时不用区分工具来源。
2. 编译器在消费位置读取生产器，扫描对象依赖，按需激活资源。变量引用继续交给 Token 处理。输出阶段解析已编译子项，保留缺值省略行为。
3. CSSRoot 提交声明。显式创建的变量可被修改和覆盖，撤销后继续使用原定义。仅类型边界发生变化，不增加一轮转换或身份判断。

| 调用 | 静态结果 | 可观察结果 |
| --- | --- | --- |
| `add(gap, '4px')` | JSSValue | 宽度声明含 `calc(var(--gap) + 4px)`，无额外变量 |
| `multiply(padded, 2)` | JSSValue | gap 从 8px 调为 10px，宽度从 24px 变为 28px |
| `token(padded)` | Token | 实例可独立覆盖，撤销后恢复当前计算结果 |
| `add(undefined, '4px')` | JSSValue | 对象存在，消费它的宽度声明省略 |

## 施工步骤

施工前运行以下检查。

```sh
bun run scriptkit:check-plan-doc "docs/plans/261223_JSSValuable输入与JSSValue输出.md"
```

当前仓库未注册该脚本，直接调用同一检查入口 `bun ../scriptkit/src/plan/cli.ts doc "docs/plans/261223_JSSValuable输入与JSSValue输出.md"`。检查未通过先修订计划。

1. **建立输入与输出契约。** 先按基线符号区分旧联合类型和对象引用，再迁移名称。用公开入口的类型用例锁定 add、递归输入和 Token 的单向赋值关系。同名 JSSValue 仍能通过编译却缩窄旧参数时，逐项回查，不能凭搜索替换结束。
2. **迁移构造和消费。** 从算术到颜色、列表、简写和 CSS 函数，核对实际返回值。沿声明、状态、修改、实例材料再到编译器核对输入。对象探测、生产器求值、资源激活、依赖顺序与直接值透传均沿用原实现。若必须包装标量或添加类别分支，停止并回查类型落点。
3. **收束公开出口。** 检查生成的声明与包入口，迁移测试、指南、行为说明和 SPEC。公共消费者无需导入旧名。若仍有必须依赖精确输出方法的生产调用，先定位真实契约，禁止无依据放宽或强转。
4. **更新 Architecture。** 按实际实现更新两份架构文档。根据最终的公开签名、模块职责和消费链更新根 Architecture.md 与样式领域 architecture.md。核对示例、结构和实际输出，再完成全量验证。

## 验收要求

- 从 `@edsolater/uikit/style-system` 验证 add 双参数均为 JSSValuable，返回类型精确为 JSSValue。标量、嵌套生产器、缺值、对象和 Token 均可传入。JSSValue 可赋给 JSSValuable，反向不成立。字符串、普通生产器、空对象均不能直接标注为 JSSValue。
- 从包入口验证 Expression 和 JSSContent 两个旧类型都无法导入，生成的公开签名不依赖它们。纯计算对象不引入资源钩子。纯计算结果不能调用 set 或充当变量修改目标。检查 color 透传与重载、状态基础值、修改回调、结构化输入及实例写入负例，拒绝因全局替换而扩大或缩小的契约。
- 按输出表对照编译文本和浏览器计算值。保留混色与相对颜色不经编译的精确输出断言。验证延迟输入不会提前读取、列表原料更新会生效、颜色通道和混色权重正确、纯资源能激活且无需虚构输出、动画和自定义函数仅按需生成定义。
- 验证 Token 的条件状态、连续修改顺序、局部覆盖和撤销未变。检查差异中没有新增运行时包装、身份重判或重复协议。对照基线统计生产代码有效行与条件数，排除测试、示例、文档、空行及注释，说明增减来源。
- 单独核对根 Architecture.md 与样式领域 architecture.md，确保两者和实际目录、文件职责、依赖关系和执行链路一致。核对指南、API 参考、行为说明和工具契约中的输入、结果、直接读取和导出说明。保留历史 Plan 原貌。
- 运行 `bun run type-check`、`bun run test:unit`、`bun run test:browser` 和 Script Kit 的 check-plan-result。任何类型反例意外通过、行为偏差或证据缺失均不得判为完成。

## 分工、状态与未决项

按 [UIKit 入口](../../AGENTS.md)、[共享入口](../../../ai-rules/AGENTS.md)、[任务分工](../../../ai-rules/rules/Agent-任务分工.md)与 [Crew](../../../ai-rules/rules/Agent-Crew-业务军队/规则.md)执行。作者调查并核验文档，独立检查者对照用户原话复核，精简者质疑额外职责。获实施授权后由执行者按[第一性原理](../../../ai-rules/rules/Code-第一性原理.md)迁移，验收者独立检查公共签名和实际行为，负责人亲验。

用户已确定公开边界并授权实施，无待裁决项。独立精简审查指出导出范围需要单独决定，现已按用户决定统一。独立约束审查发现编译测试无法覆盖直接读取，已将两条验证路径分别保留。Script Kit 初检指出施工命令和架构更新要求不完整，已分别补齐。实施时以实际包声明与消费测试验证。
