/**
 * 从独立 Edge trace 取得表格所在渲染进程、合成帧和工作区间。
 *
 * 同一帧里的主线程、合成与栅格工作按墙钟交集求并集。物理输出与页面分属不同层，
 * 设备支持的刷新率、页面提交状态和帧内工作量分别交给门禁判定。
 */
/** 8ms 仅用于归因滚动帧的工作余量，不作为静止操作的验收门槛。 */
const budget = 8
const hz = 120
const period = 1000 / hz

/** Chrome 为同一个显示槽报告的合成结果。 */
interface FrameReporter {
  state: string
  layer_tree_host_id: number
  frame_source: number
  frame_sequence: number
  has_missing_content?: boolean
  checkerboarded_needs_raster?: boolean
  checkerboarded_needs_record?: boolean
}

/** 本分析器实际消费的 trace 字段；其余浏览器诊断数据原样留在归档中。 */
export interface TraceEvent {
  name: string
  ph: string
  cat?: string
  pid: number
  tid: number
  ts: number
  dur?: number
  id2?: { local?: string }
  args: {
    name?: string
    layerTreeId?: number
    frameSeqId?: number
    frame_reporter?: FrameReporter
    args?: { frame_time_us: number; sequence_number: number; interval_us: number }
  }
}

/** 时间线的两端均使用 trace 的微秒时钟。 */
type Interval = [number, number]

/** 一次观测可能同时有主线程与合成线程在工作，不应计算两遍。 */
function union(intervals: Interval[]) {
  const merged: Interval[] = []
  for (const [start, end] of intervals.sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1)
    if (last && start <= last[1]) last[1] = Math.max(last[1], end)
    else merged.push([start, end])
  }
  return merged
}

/** 计算每个完整帧区间与已合并工作段的交集。 */
function frameWork(bounds: number[], intervals: Interval[]) {
  const values = []
  let cursor = 0
  for (let f = 1; f < bounds.length; f++) {
    const start = bounds[f - 1]
    const end = bounds[f]
    while (cursor < intervals.length && intervals[cursor][1] <= start) cursor++
    let busy = 0
    for (let i = cursor; i < intervals.length && intervals[i][0] < end; i++) {
      busy += Math.max(0, Math.min(end, intervals[i][1]) - Math.max(start, intervals[i][0]))
    }
    values.push({ start, end, ms: busy / 1000 })
  }
  return values
}

/** 分位数只解释分布，任何超过上限的完整帧仍会失败。 */
export function distribution(values: number[]) {
  if (!values.length) throw Error('没有有效帧样本')
  const sorted = [...values].sort((a, b) => a - b)
    const at = (p: number) => sorted[Math.round((sorted.length - 1) * p)]
  return { count: sorted.length, median: at(0.5), p95: at(0.95), p99: at(0.99), max: sorted[sorted.length - 1] }
}

/** 以页面标记锁定渲染进程，匹配此页面的合成树，缺少真实事件时拒绝推断。 */
export function inspectTrace(events: TraceEvent[]) {
  const first = events.find(e => e.cat?.includes('user_timing') && e.name.startsWith('table:begin:'))
  if (!first) throw Error('trace 缺页面操作标记')
  const pageEvents = events.filter(e => e.pid === first.pid)
  const threads = events.filter(e => e.name === 'thread_name')
  const main = threads.find(e => e.tid === first.tid && e.pid === first.pid)
  if (main?.args.name !== 'CrRendererMain') throw Error('标记不在页面渲染主线程')
  const compositor = threads.find(e => e.pid === first.pid && e.args.name === 'Compositor')
  if (!compositor) throw Error('缺页面合成线程')
  const starts = pageEvents.filter(e => e.name === 'BeginFrame' && e.tid === compositor.tid && e.ph === 'I')
  const reports = pageEvents.filter(e => e.name === 'PipelineReporter' && e.tid === compositor.tid).sort((a, b) => a.ts - b.ts)
  const trees = [...new Set(starts.map(e => e.args.layerTreeId))]
  if (trees.length !== 1) throw Error('无法唯一定位页面合成树：' + trees)
  const tree = trees[0]
  const pending = new Map<string, TraceEvent>()
  /** Chromium 在同一异步轨道记录本次合成的报告和交换反馈；其他帧可以在同一时刻结束。 */
  const swaps = new Set<string>()
  for (const e of pageEvents) {
    if (e.tid === compositor.tid && e.name === 'SwapEndToPresentationCompositorFrame' && e.ph === 'e' && e.id2?.local) {
      swaps.add(e.id2.local + '/' + e.ts)
    }
  }
  /** 同一来源的一次 BeginFrame 可分叉成主线程与合成线程两份报告。 */
  const outcomes = new Map<string, { sources: Set<number>; states: Set<string> }>()
  for (const event of reports) {
    const id = event.id2?.local
    if (!id) throw Error('合成报告缺少异步关联 ID')
    if (event.ph === 'b') pending.set(id, event)
    if (event.ph !== 'e' || !pending.has(id)) continue
    const begin = pending.get(id)!
    pending.delete(id)
    const frame = begin.args.frame_reporter
    if (!frame || frame.layer_tree_host_id !== tree) continue
    const slot = begin.ts + '/' + frame.frame_sequence
    const outcome = outcomes.get(slot) ?? { sources: new Set<number>(), states: new Set<string>() }
    outcome.sources.add(frame.frame_source)
    outcome.states.add(frame.state)
    if (frame.state === 'STATE_PRESENTED_ALL' && swaps.has(id + '/' + event.ts)) outcome.states.add('CONFIRMED')
    if (frame.has_missing_content || frame.checkerboarded_needs_raster || frame.checkerboarded_needs_record) {
      outcome.states.add('MISSING_PIXELS')
    }
    outcomes.set(slot, outcome)
  }
  if (![...outcomes.values()].some(outcome => outcome.states.has('CONFIRMED'))) throw Error('缺本页完整呈现的同轨交换反馈')
  /** Scheduler 的 JSON 将来源 ID 截到 32 位；在本页唯一完整帧源内，以合成线程、帧时刻和序号匹配请求。 */
  const requestedPeriods = new Map<string, number[]>()
  for (const e of pageEvents) {
    const args = e.args.args
    if (e.tid !== compositor.tid || e.name !== 'Scheduler::BeginFrame' || e.ph !== 'X' || !args) continue
    const slot = args.frame_time_us + '/' + args.sequence_number
    const periods = requestedPeriods.get(slot) ?? []
    periods.push(args.interval_us)
    requestedPeriods.set(slot, periods)
  }
  const gpu = threads.filter(e => e.args.name === 'CrGpuMain')
  const viz = threads.filter(e => e.args.name === 'VizCompositorThread')
  if (!gpu.length || !viz.length) throw Error('缺 GPU 主线程或显示合成线程工作证据')
  const key = (e: TraceEvent) => e.pid + '/' + e.tid
  const critical = new Set([main, compositor, ...gpu, ...viz].map(key))
  const tasks = events.filter((e): e is TraceEvent & { dur: number } => e.ph === 'X' && typeof e.dur === 'number' && e.dur > 0)
  const top = tasks.filter(e => critical.has(key(e)) && e.name === 'ThreadControllerImpl::RunTask')
  for (const thread of critical) if (!top.some(e => key(e) === thread)) throw Error('缺真实顶层任务：' + thread)
  const raster = tasks.filter(e => e.pid === first.pid && e.name === 'TaskGraphRunner::RunTask')
  const busy = union([...top, ...raster].map(e => [e.ts, e.ts + e.dur]))
  const mainOnly = union(top.filter(e => e.tid === main.tid && e.pid === main.pid).map(e => [e.ts, e.ts + e.dur]))
  const present = pageEvents.filter(e => e.name === 'AnimationFrame::Presentation')
  const slots = starts.toSorted((a, b) => a.ts - b.ts)
  const phases = []
  for (const begin of pageEvents.filter(e => e.tid === first.tid && e.name.startsWith('table:begin:'))) {
    const name = begin.name.slice('table:begin:'.length)
    const end = pageEvents.find(e => e.tid === first.tid && e.name === 'table:end:' + name && e.ts > begin.ts)
    if (!end) throw Error('缺操作终点：' + name)
    const inside = (item: TraceEvent) => item.ts >= begin.ts && item.ts <= end.ts
    const firstIndex = slots.findLastIndex(slot => slot.ts <= begin.ts)
    const lastIndex = slots.findIndex(slot => slot.ts >= end.ts)
    if (firstIndex < 0 || lastIndex < 0) throw Error('trace 缺操作首尾的相邻帧：' + name)
    const active = slots.slice(firstIndex, lastIndex + 1)
    const bounds = active.map(e => e.ts)
    const work = frameWork(bounds, busy)
    const intervals = bounds.slice(1).map((t, i) => (t - bounds[i]) / 1000)
    const mainWork = frameWork(bounds, mainOnly)
    /** 只以原生移动的区间验收呈现；静止任务的总耗时继续保留作归因。 */
    const motions = pageEvents.filter(e => e.name.startsWith('table:motion:start:' + name + ':')).map(start => {
      const suffix = start.name.slice('table:motion:start:'.length)
      const finish = pageEvents.find(e => e.name === 'table:motion:end:' + suffix && e.ts >= start.ts)
      if (!finish) throw Error('缺原生滚动终点：' + suffix)
      const before = slots.findLastIndex(slot => slot.ts <= start.ts)
      const after = slots.findIndex(slot => slot.ts >= finish.ts)
      if (before < 0 || after < 0) throw Error('原生滚动首尾缺刷新槽：' + suffix)
      const moving = slots.slice(before, after + 1)
      const missed: number[] = []
      /** 周期取自调度参数，报告完整来源取自 PipelineReporter，避免用线程唤醒的首尾偏差估计刷新率。 */
      const intervalsUs = new Set<number>()
      const invalidPeriods: number[] = []
      const sources = new Set<number>()
      const sequenceGaps: number[] = []
      for (const [i, slot] of moving.entries()) {
        const id = slot.args.frameSeqId
        if (id === undefined) throw Error('刷新槽缺序号：' + suffix)
        if (i && id !== moving[i - 1].args.frameSeqId! + 1) sequenceGaps.push(id)
        const key = slot.ts + '/' + id
        const periods = requestedPeriods.get(key)
        if (periods?.length !== 1 || !Number.isSafeInteger(periods[0]) || periods[0] <= 0) invalidPeriods.push(id)
        else intervalsUs.add(periods[0])
        // 末端只界定上一个完整槽的终点，该帧自身可在运动结束后才完成。
        if (i === moving.length - 1) continue
        const outcome = outcomes.get(key)
        for (const source of outcome?.sources ?? []) sources.add(source)
        const states = outcome?.states
        if (!states || states.has('MISSING_PIXELS') || !(states.has('CONFIRMED') || states.size === 1 && states.has('STATE_NO_UPDATE_DESIRED'))) missed.push(id)
      }
      const intervals = moving.slice(1).map((slot, index) => (slot.ts - moving[index].ts) / 1000)
      const cadence = { sourceIds: [...sources], intervalsUs: [...intervalsUs], invalidPeriods, sequenceGaps }
      const at120Hz = sources.size === 1 && Number.isSafeInteger(cadence.sourceIds[0]) && cadence.sourceIds[0] >= 0
        && invalidPeriods.length === 0 && intervalsUs.size > 0 && isAtLeast120Hz(1_000_000, Math.max(...intervalsUs))
      return { start: start.ts, end: finish.ts, missed, missingStarts: missedSlots(intervals), cadence,
        at120Hz, slots: distribution(intervals), elapsedMs: (moving.at(-1)!.ts - moving[0].ts) / 1000 }
    })
    const spikeStart = pageEvents.find(e => e.name === 'table:negative:start' && inside(e))
    const spikeEnd = pageEvents.find(e => e.name === 'table:negative:end' && inside(e))
    const spike = spikeStart && spikeEnd ? { ms: (spikeEnd.ts - spikeStart.ts) / 1000,
      rejected: work.some(f => f.ms > budget && f.end > spikeStart.ts && f.start < spikeEnd.ts) } : undefined
    // 整段长任务和布局用时用于归因；跨刷新周期的任务不能只看到按帧截断后的最大值。
    const mainTasks = tasks.filter(e => e.pid === main.pid && e.tid === main.tid && inside(e))
    const taskMaximum = mainTasks.reduce((max, task) =>
      task.name === 'ThreadControllerImpl::RunTask' ? Math.max(max, task.dur / 1000) : max, 0)
    const layout = mainTasks.filter(e => e.name === 'Layout')
    phases.push({ name, spike, busy: distribution(work.map(f => f.ms)), main: distribution(mainWork.map(f => f.ms)),
      maximumMainTask: taskMaximum, layout: { count: layout.length, totalMs: layout.reduce((sum, task) => sum + task.dur / 1000, 0) },
      overBudget: work.filter(f => f.ms > budget), motions, presentations: present.filter(inside).length,
      missingStarts: missedSlots(intervals), slots: distribution(intervals),
      sourceThreads: [...critical], page: first.pid, layerTree: tree })
  }
  return phases
}

/**
 * 直接比较显示信号的分数或帧源的每秒微秒数与单帧周期，保持 119.88Hz 等分数的原始精度。
 */
export function isAtLeast120Hz(numerator: number, denominator: number) {
  return Number.isSafeInteger(numerator) && Number.isSafeInteger(denominator)
    && denominator > 0 && numerator >= hz * denominator
}

/** 间隔超过一个半周期意味着至少跨过了第二个刷新槽；8ms 工作预算另判。 */
export function missedSlots(intervals: number[]) { return intervals.filter(t => t > 1.5 * period) }
