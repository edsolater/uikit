# State 等待完成值并兼容 Promise 协议

目标是让 State 的惰性读写、同步更新顺序与原生异步接入容易理解。业务计算只由实际读取启动。val 取得同步完成前缀，slice 固定当时的工作，首次消费切片才请求完整结果。可读性和职责清楚优先，不为保留已有代码或追求跑分而延长逻辑。

本轮保留 autoTrackRunner 的提取职责，内部改用直接、明确的 State 依赖通知。上一版 checkpoint、dispatch 身份比较、递归 prepare 与原生观察两条通路退出。用户已暂存的版本是基线证据，不是必须保留的设计；Git index 不修改，所有施工只进入工作区，不改业务、配置、依赖或 dist，不提交。

## 本轮方向与职责

```mermaid
flowchart LR
    W[State 更新登记] --> N[同步通知直接依赖方]
    N --> D[下游只登记来源工作]
    D -->|val| R[实际读取]
    D -->|slice| S[当次切片]
    S -->|await 或 then| R
    R --> E[TodoStepsManager 顺序执行]
    E --> V[val 当前完成前缀]
    E --> P[切片完整结果]
```

来源只有真正执行以后才知道它读取了哪些 State；未执行时保持未知。函数 compute 在构造时执行一次并记录固定依赖；直接 State／State 数组不在声明时消费，而在实际读取时取得最新值。依赖变化只安排 sideEffect。存在 compute 时只追踪 compute，sideEffect 的额外 State／原生 signal 读取不订阅；没有 compute 时，sideEffect 首次读取追踪并随分支清理。compute: undefined 仍表示有 compute，别名沿用工厂归一。返回 State 独立跟随，节点变化不重放已经成功的来源函数。

| 载体 | 职责 | 本轮删除与接管 |
| --- | --- | --- |
| `core.ts` | 保存完成值、未读步骤和当次执行；发布成立的更新与完成进展。 | 直接同步通知内部依赖方，删除只为身份检查服务的记录和重复准备入口。 |
| `auto-track-runner.ts` | 有 compute 时管理构造依赖，无 compute 时管理 sideEffect 动态依赖；返回 State 独立跟随。 | 用真实读取后的 State 订阅关系安排待办；删除 checkpoint Map、递归输入准备及与原生通知端交叉验证的双通路。 |
| `state-steps.ts` | 消费当次选定的工作，保存同步进度与异步结果。 | 保持执行边界，不接管依赖通知或新增兼容层。 |
| `tools/createState.ts` 与读取工具 | 保持工厂参数、普通计算、默认值、插件、val 与 slice 的公开合同。 | 按实际内部协议接线，不改变业务表达。 |

createState 的 map 选项与 state 的 options.map 退出。state(input, sideEffect) 先复用或创建一次来源 State，再委托 createState(node, sideEffect)，不另设映射机制；多来源隐式追踪仍写普通读取函数。defaultValue 与 withDefault 保留，普通数据的 map 属性不受影响，不增加运行时拒绝设施。

显式 State 依赖可以直接收集、订阅并在分支替换时清理。通知只登记未求值工作，不读取上游业务值。Solid 继续承担原生 signal、NotReady、Loading 与作用域接入，不能为了强行保持“零手工关系”而重新制造绕行。State.subscribe 的业务 getter 通知与内部待办失效通知分清用途。

## 核心合同与边际

下表是目的所需的行为边界，具体验收值、引用和调用次数是检验表现，不规定私有字段、列表形状或 Signal 数量。

| 核心责任 | 验收表现 |
| --- | --- |
| 计算由实际消费驱动 | 没人读，set 与 flush 都不运行业务；已读取过的多层链同样成立。 |
| 单次工作共享结果 | updater 每项执行0次或1次；成功结果与对象引用复用，空 flush 不重算。 |
| 写入顺序同步一致 | 上游先更新、本地后覆盖，后写的本地值成立。 |
| 当前值与完整请求分工 | val 返回同步完成前缀。slice 固定当时的工作和已知上游引用，后续写入不扩大旧切片。只取得切片时函数调用次数为 0，首次消费才推进。 |
| 构造与消费分工 | 函数 compute 一次并固定结果；直接 State／State 数组持续输入。依赖变化只安排读取时执行的 sideEffect。 |
| 跟随实际来源 | 分支退出旧依赖；返回 State 包括异步返回都持续跟随，不重跑成功来源函数。 |
| 原生异步与公开接入保留 | 首次无值由 NotReady／Loading 接管；保留错误、通知、equals、owner、工厂、插件及公开 API。 |

例如已有同步1，依次登记 +1、等待10、+1，val 取得2，slice 等待11。上游 set(Promise10) 后直接 slice 两倍下游必须等到20，不要求业务补 flush。直接写入 Promise 时，等待期间仍可读取旧前缀。若请求先成功，直接用其结果替换此前内容，跳过尚未消费的旧步骤。后加的相对步骤保留，更晚直接写入的值优先，旧切片沿原范围交付。

没有实际消费证据且实现代价高的恶意循环等假想组合，只记录限制。同步顺序、缓存般的复用与异步跟随不是边际，不能为了简化而放弃。遇到失败先判断职责与架构，不为全绿增加补丁。

## 实施与验收

1. 保存暂存区清单与哈希、当前 State 文件及 dist 清单。保留现有行为断言，唯一新增的已消费三层链测试继续冻结；重复测试不迁回。
2. 以直接依赖通知重组 autoTrackRunner，移除上一轮 checkpoint 与递归 prepare 双通路。检查正常值和普通读取的主线是否清楚，不新增防御或历史兼容。
3. 正式 `#` 版本稳定后运行领域行为、整体单测、浏览器、类型和永久九场景行为检查；既有失败保持可见，实际结果写入 `agents/run/state-input-direct-private/`。
4. 统一 compute／sideEffect：createState 的函数 compute 构造一次，直接 State／State 数组持续输入；state(input, sideEffect) 先复用或创建一次来源节点再委托，不恢复 map 选项或独立映射机制。
5. 复核简洁调用与原行为，验证未读不算、缓存对象、最新输入及完整异步切片。此前 private 对照属于已完成研究，本轮不重新计时；用户当前 set 类型错误作为独立基线保留，不以改业务或恢复旧重载掩盖。

测试通过和行数变化仅是表现。最终还要独立检查通知、求值、等待的边界是否直接，确认 checkpoint 与双通路真正删除，而不是换名保留。暂存区、dist 和配置依赖的结束哈希需与基线一致。

本轮遵循 [AI Rules 入口](../../../ai-rules/AGENTS.md)、[Plan 写法](../how-to-write-plan.md) 与 [第一性原理](../../../ai-rules/rules/Code-第一性原理.md)。方案由独立约束检查者复核；实现与测量事实保存在 Agent Run，不在本 Plan 累积运行日志。公开行为与已知限制见 [State SPEC](../../src/foundation/createState/SPEC.md)。
