# Table 的滚动优先与 120Hz 验收

这组测试验证 [Table 低开销滚动 Plan](../../../docs/plans/261126_Table低开销滚动.md)：滚动时让浏览器移动已发布内容，应用渲染在协作边界暂停，停滚后先补当前可见内容。远跳未预建区域在运动中暂缺正文已获允许，不能因此豁免已有内容错位或停滚后不补齐。

## 运行

仓库自写工具全部使用 TypeScript，由 Bun 执行。运行 `bun run test:performance:table` 会生成实际源码声明、严格检查驱动/分析器/页面/自测，运行纯分析器自测，再构建生产页面并串行启动无头 Edge。无头适合行为诊断，缺少真实显示输出时仍非零退出，不能当作真实 120Hz 通过。

Table 和 Piv 共用 [专项类型检查](../check-types.ts)。每次运行在 `agents/run/` 新建独立目录存放本次源码生成的声明，避免历史同名文件遮蔽现有目录入口。专项各自的严格类型配置继续生效。

在获准控制的专用 Windows 测试机上，使用单一活动的 120Hz 或更高刷新率输出，执行 `bun run test:performance:table --present`。命令只启动自己的独立 Edge 窗口访问本机页面，所有退出路径关闭浏览器和服务。统计统一写入仓库根 `analysis/年月日_时分秒_Table.json`，生产产物、原始压缩 trace 和截图仍在 `agents/run/table-120hz/<运行时间>/`，由统计中的路径引用。

第三方 Vitest 的入口仍是它自己的 `.mjs` 文件，由 Bun 启动；本目录不保留自写 MJS 或 Node 运行器分支，也不更改第三方源码。

## 证据与判定

生产页面保持 1000 条记录、名称列和 100 个指标，正文视口 800 × 400 CSS 像素。每趟在独立上下文测冷组，随后重载，并在挂载前证明同一 IndexedDB 行列作用域已有历史，才测暖组。真实输入包含纵横鼠标滚动、反向、触摸惯性、键盘与原生滚动条；90 次 × 20px 脚本路径保留用于重复性和功能观察，不单独代表用户滚动流畅。

- **显示与帧源周期**。Windows 的活动输出须提供至少 120Hz 的物理模式，以精确分数核对。页面的原生 scroll / scrollend 界定运动区间。每个 BeginFrame 必须在同一页面合成线程找到唯一的 Scheduler::BeginFrame，用帧序号和明确的 frame_time_us 匹配，读取浏览器给这一帧安排的 interval_us。120Hz 在 Chromium 的整数微秒表示中是 8333µs。119Hz 和 90Hz 即使逐次呈现也会失败。运动首尾的实测跨度及 rAF 分布保留作诊断。Windows 等待垂直同步后才采样帧时刻，两个端点的相位差没有固定的 0.1ms 上限。[Chromium 帧源](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/ui/gl/vsync_thread_win.cc) · [BeginFrameArgs](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/components/viz/common/frame_sinks/begin_frame_args.cc)
- **逐槽呈现**。运动区间的刷新槽和序号须连续。每个应呈现的槽都要有本页合成树、同一帧源的完整 PipelineReporter，并在该报告自己的异步轨道上取得同一终点的显示交换反馈。缺报告、缺像素或缺反馈会失败。浏览器单独报告本槽无更新时可复用已有画面。主线程 AnimationFrame::Presentation 的次数用于诊断，纯合成滚动也有自己的呈现反馈。[合成器帧报告](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/cc/metrics/compositor_frame_reporter.cc) · [Blink 主线程跟踪](https://chromium.googlesource.com/chromium/src/third_party/+/refs/heads/main/blink/renderer/core/frame/animation_frame_timing_monitor.cc)
- **暂停与续做**：独立 audit 趟额外记录真实自定义 renderer 调用及 Table DOM MutationObserver；运动中启动 renderer 或发布 DOM 即失败。此前已准备的格子在运动时仍核对身份、内容及可见性，不能借“未知区暂缺”隐藏已有内容。性能/trace 趟继续使用默认正文路径，不把计数包装的开销当作基准。
- **异步与来源**：audit 在真实运动期间修改普通数据、已有嵌套 State、让已订阅的 Promise 完成，并改变样式。运动中要求不发布；停止后回到原点检查 -1/-2/-3 和真实 padding，之后恢复标准输入，避免后续刷新混用预期。
- **停稳完整性**：每个动作结束后等待原生终点，再检查当前真实可见正文。尾部另查两轴余量、全文和实际截图墨迹；保留受控选择、同键节点、数据缩短重排、回收边界和卸载后无迟到内容的检查。

运动中与停稳后共用[可见轨道采样](coverage.ts)。按滚动容器内边界与固定表头、首列的实际位置求交集，保留露出至少一个 CSS 像素的轨道。固定首列也在其可见交集内采样。每格用交集内靠近中心的整数坐标检查最上层命中，避免半像素坐标被舍入到相邻格。

观察趟的 `coverageAfterScrollEndMs` 从该动作最后一次原生 `scrollend` 起算，取动作结束位置首次逐格命中完成的观测时间。若动作结束前尚未采到完整正文，采用后续停稳检查在同一位置首次通过的时间。若视口位置已变且缺少同位置的完整样本，该项留空。数值含两次采样之间的延迟，以及跨进程进入停稳检查时的等待，作为补齐耗时的上界诊断。原有时钟和合成轨迹趟不增加逐格观测。

首屏、静止整批数据更新和销毁的耗时、逐帧 CPU 工作仍写入报告作归因。8ms 用于观察滚动帧余量，不再把全部静止操作统一压入 8ms 硬门槛。trace 的 GPU 进程 CPU 任务并非 GPU 硬件执行时长。

## 负控

执行 `bun run test:performance:table --present --negative-control` 会在独立 audit 趟的真实运动中故意改写一个实际格子的正文。必须观测到该次 DOM 发布并命中“滚动期间暂停渲染与发布”失败项；不能只靠环境失败证明门禁有效。纯分析器自测另外验证漏合成报告、缺刷新槽、90Hz 和静止长任务的判定边界。
