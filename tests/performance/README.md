# 性能采样

本目录的自写驱动使用 Bun + TypeScript。所有统计是仓库根 `analysis/` 下的普通 JSON，文件名如 `2026-11-28_13-27-33_Piv.json`，注明北京时间和完整 ISO 时间；同名文件拒绝覆盖。构建、日志和 trace 等大型诊断产物仍放 `agents/run/` 并由 JSON 引用，历史记录不迁移。

| 命令 | 实际覆盖 | 当前边界 |
| --- | --- | --- |
| `bun run test:performance:piv` | 生产浏览器中 1000 个真实连接节点；裸挂载、带声明挂载、文本/title、color、清除与卸载；原生 DOM 对照及独立字段求值校验 | 运行成本基线，不是 FPS；不覆盖 Plugin、Kit `$styleConfig` 或所有组件 |
| `bun run test:performance:state` | 既有 State 与 Solid 原生构造、读取、更新、未消费复杂计算和来源恢复场景 | Bun worker 实际开启显式 GC；报告两种求值策略的不同工作量，不设无依据倍率线 |
| `bun run test:performance:table --present` | 完整 1000×101 表的真实输入、呈现、暂停边界、来源与晚结果、停滚补齐 | 保留真实 120Hz 判失败标准；当前架构与测试仍在讨论/施工，已有失败不因输出整理而变成通过 |

## Piv 指标示例

`results` 中 `scenario = declared` 的 `variants.piv.mount.medianMs = 15.3` 表示一批 1000 个带声明 Piv 的挂载与 `flush` 合计中位约 15.3ms；不是每节点 15.3ms，也不是一帧时间。JSON 保留五轮原始样本、最小/中位/最大值和每节点摊销微秒。

属性场景同时把 `内容 0`／`标题 0` 改为 `更新内容 0`／`更新标题 0`；样式场景改 color。清除时只退出动态 title、color 和 children，title/color 必须恢复底层声明，固定 id/class/data-index/aria-label/padding 保留。每一步都检查同一批节点，卸载后再更新来源不得写回旧节点。无关 aria-label getter 的计数用独立非计时用例验证。

各段时间包含 JS 操作及真实 `flush`；DOM 断言在计时外。`layout` 是全部操作后的一次强制布局读取，不能代表每阶段布局、绘制或帧率。原生对照直接产生同等可见 DOM 结果，是直接操作下限；Piv 释放还包含框架作用域和声明恢复，差值不能全算成 Piv 单一机制的开销。

比较一次实现优化时，运行 `bun tests/performance/piv/compare.ts analysis/基线文件.json`。基线 JSON 引用的 production 构建必须仍在原位；驱动把该构建和当前构建顺序加载到同一页面，保留各自运行时，并以相同 fixture、预热和五轮 AB/BA 操作采样。`PivComparison.json` 记录两侧原始样本、基线/当前中位耗时及变化量，负百分比表示耗时下降。原生 DOM 对照仍是成本下限，不充当旧实现。

## Piv 分层归因

运行 `bun tests/performance/piv/attribution-run.ts`，在同一 production 页对照原生 DOM、Solid 直接 JSX、Dode 和 Piv。空/静态场景只保留一份 Solid 模板；动态/两层场景分别用原生 signal 与相同 UIKit State + `val`，共 18 组，每组 1000 节点、预热一次、五轮轮换起点。静态臂传普通数据字段和字符串 children；静态/动态臂字段数量相同。标题、文本、颜色分别计时，只有两层场景执行 clear 回退。

数据源及宿主准备在计时外，阶段内只做操作与 `flush`。每阶段后检查最终 DOM 与节点身份；低层也清理本次接管字段和 children，释放后检查真实属性与来源迟到写入。它们只匹配此处的选定序列，没有实现完整 Piv 多来源、Plugin 等契约。报告 `PivAttribution` 用来定位差距出现的边界，差值不能相加为“必要成本”百分比分摊，也不能凭功能更多断言额外工作都必要。若补充 CPU profile，必须在 setup 后启动，只覆盖待分析阶段，停止后再断言和释放；profile 不混入普通耗时结果。

归因矩阵的新旧实现对照可运行 `bun tests/performance/piv/attribution-run.ts analysis/归因基线.json`。驱动在同页顺序加载冻结基线和当前 API，要求 fixture 与构建 CSS 相同，各自创建来源和 owner；18 个组合的每轮再按 AB/BA 交替两个版本，共 180 个样本。`PivAttributionComparison` 保留两侧分布及同轮差；signal/原生层也保留，帮助识别环境波动，不把分布中位差与同轮差中位混称。

Piv/State 的 `correctness.status` 是行为验证结果，`performance.acceptance = unassessed` 表示仅采集基线，没有统一耗时通过线。Table 的 `acceptance` 则是已有真实滚动验收。元数据在构建/采样前捕获，`workingTreeDirty` 包括统计产物等工作树事实，具体受测源码以有限文件哈希为准。

## 尚未独立覆盖

Piv 的实际调用已经经过 HTML、style 绑定与清理，但这些指标不能逐层分摊。DOMProxy 的等待/取消成本、StableCell 的测量/动画成本尚无正式独立基准；其它组件也未逐一采样。本次先补齐 Piv 和统一既有 State/Table 输出，不用一个基准冒充全组件性能结论。
