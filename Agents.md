# Agent 入口

## 文件职责

- 本文件只做当前仓库的 agent 入口。
- 开始任何任务前，进入 [AI Rules Agent 入口](D:/mycode/ai-rules/AGENTS.md)；共享规则的选择、执行和验收全部由该入口负责。
- 除共享入口要求显式保留的固定约束与两库语义外，本文件只补充 UIKit 独有的阅读顺序与项目边界，不连接或复制 AI Rules 内部 Rule。

## 项目阅读顺序

- 查找、定义或调用 Plugin 时，先查 [Plugin 能力索引](docs/reference/PluginIndex.md)，再按 [Plugin 命名习惯](docs/guide/Plugin命名习惯.md) 和 [Plugin 使用参考](docs/reference/Plugin.md) 核对入口、配置结果和宿主接入。
- 设计或修改 Kit 组件、编写组件调用与示例前，必须读取并遵守 [Kit 公约](docs/guide/Kit公约.md)，先按其中“从用户用途确认组件契约”核对需求依据。UIKit 面向用户自己的持续用途；第三方惯例、已有调用、Agent 撰写的 SPEC 和测试都须接受这项核对。发现调用方正在承担组件应有的呈现、交互或性能责任时，按公约停止依赖该假设的实现并修正契约。
- 编写或修改组件实现、调用、示例及测试前，先读[组件 `as` 使用规则](docs/guide/组件as使用规则.md)，确认默认宿主及使用 `as` 的授权要求。

- 新增或修改组件及其样式前，先读本项目的 [样式文件写法](docs/style/样式文件写法.md)，再决定样式落点；Kit 组件样式写入 `styles.ts`，示例与其他组件样式写入 `.style.ts`，`.css` 仅限 App 背景、reset 等根级职责，不能承载组件规则。
- 新增或修改 UI 组件前，同时读 [组件职责与样式归属](docs/guide/组件职责与样式归属.md) 和 [组件结构查看](docs/guide/组件结构查看.md)。组件统一通过公开 `kit()` 定义，由 Kit 接管身份边界；`ComponentIdentityMarker` 仅供 Kit 内部使用，组件作者和使用方不得直接导入或手工包裹。验收核对 Kit 的统一接入、实际组件依赖与样式所有权，不能以类型或页面运行通过代替。
- 查当前仓库结构、模块边界和调用链时读 [Architecture.md](Architecture.md)。
- 编写或审查 JSX 属性与响应式数据传递时，先读 [JSX 与 State 的简洁写法](docs/guide/JSX与State的简洁写法.md)，判断 Source 直接传递、终端自动取值、必要运算及派生 State 的边界。
- 写 Guide 或 Plan 时读 [Guide 写法](docs/how-to-write-guide.md) 和 [Plan 写法](docs/how-to-write-plan.md)。

## 当前项目边界

- 当前仓库是 SolidJS UIKit 项目。
- 本仓库自写的开发脚本、测试（含性能测试）和临时验证脚本统一采用 **Bun + TypeScript**：源码使用 `.ts`／`.tsx`，由 Bun 执行脚本或启动现有测试工具。只有实际验证了工具能力限制并说明必要性，才对具体环节采用其他组合，不因省去 TypeScript 执行配置而默认使用 Node 或 `.mjs`。
- Foundation 是 UIKit 与 Solid 运行时的接入边界。`src/foundation/` 之外的逻辑与业务代码（含示例）不得直接 import 或 export `solid-js`、`@solidjs/web` 及其子路径，包含类型导入。UIKit 能力从 Foundation 取得，内部原生计算与作用域工具从 `@/foundation` 取得，测试可按验证需要直接引用 Solid，具体职责见 [Foundation SPEC](src/foundation/SPEC.md)。
- 可以按任务需要修改已有共享组件；新增共享组件须先取得用户明确批准。
- 所有 Agent 的临时任务文件统一写入仓库根目录下的 `agents/run/`。
- 默认只考虑最新浏览器和现代 CSS 能力，不为旧浏览器保留兼容层。
- 显示面统一简体中文，包括 UI 文案、日志、终端输出、注释、docstring 和 Markdown 说明。
- 代码结构面统一英文，包括变量名、函数名、类名、方法名、属性名、生产源码文件名、目录名、类型名和数据字段名。与源码同名的相邻测试沿用英文；领域 `test/` 中的流程测试以中文描述验证目的，保留 `.test.ts`、`.browser.test.ts` 等英文测试后缀。
- 整个 UIKit 用单个下划线后缀 `_` 表示已配置的能力。保存配置结果时使用该后缀，如 `navigation_`。普通重名按用途区分，不使用该后缀消除冲突。

## 固定约束与基础能力

从任务目的推导最少必要职责，通用函数与基础能力优先复用 FNKit，前端组件、hooks、交互和样式能力优先复用 UI Kit。新增判断、抽象和测试必须说明它解决了什么实际问题；独立审查从用户原话出发，检查必要性，不只检查正确性。

| 库                         | 能力语义                                                                             | 本地源码与查证顺序                                                                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| FNKit：`@edsolater/fnkit`  | 通用 TypeScript 函数与基础能力，包括类型判断、集合、对象、异步任务、事件和数据流处理 | `D:/mycode/fnkit`；先读 [reference.md](D:/mycode/fnkit/reference.md)，再核对 [src/index.ts](D:/mycode/fnkit/src/index.ts) 的公开出口和对应源码契约 |
| UI Kit：`@edsolater/uikit` | 基于 SolidJS 的前端基础能力，包括 UI 组件、hooks、交互和样式设施；即当前仓库         | `D:/mycode/uikit`；先读 [README.md](README.md)、[Architecture.md](Architecture.md)，再核对 [src/index.ts](src/index.ts) 的公开出口和对应源码契约   |

优先复用须查证实际契约及框架是否适配；不能复用时说明实际差异。具体必要性判断、独立审查和验收仍从统一 AI Rules Agent 入口取得。

## 维护方式

- 发现共享规则缺口时，回到 AI Rules Agent 入口处理，不在本文件补写通用规则。
- 除上述固定内容外，只有当前仓库独有、且不适合迁移到通用规则项目的入口信息，才允许写进本文件。
- 本文件应保持轻量；新增内容前先判断是否应该放进 `ai-rules` 或 [Architecture.md](Architecture.md)。
