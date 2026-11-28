/** 用已知时钟、帧身份和呈现结果验证正式分析器，操作标记落在首尾两个完整槽内。 */
import { test } from 'vitest'
import assert from 'node:assert/strict'
import { inspectTrace, isAtLeast120Hz, type TraceEvent } from './trace'

/**
 * 生成单个页面在真实运动或静止更新中的证据。周期由调度源独立提供，
 * frameTimes 允许单独校准线程唤醒偏差，renderer 没有主帧时也能由合成器完成呈现。
 */
function createTrace(frameTimes: number[], intervalUs = 8333, moving = true) {
  const events: TraceEvent[] = []
  function push(tid: number, name: string, ph: string, ts: number, extra: Partial<TraceEvent> = {}) {
    events.push({ pid: 10, tid, name, ph, ts, args: {}, ...extra })
  }
  for (const [index, name] of ['CrRendererMain', 'Compositor', 'CrGpuMain', 'VizCompositorThread'].entries()) {
    push(index + 1, 'thread_name', 'M', 0, { args: { name } })
    push(index + 1, 'ThreadControllerImpl::RunTask', 'X', 20, { dur: index === 0 ? 8270 : 300 })
  }
  for (const [sequence, frameTime] of frameTimes.entries()) {
    push(2, 'BeginFrame', 'I', frameTime, { args: { layerTreeId: 4, frameSeqId: sequence } })
    push(2, 'Scheduler::BeginFrame', 'X', frameTime + 100, { args: { args: {
      frame_time_us: frameTime, sequence_number: sequence, interval_us: intervalUs,
    } } })
    // 合成报告和对应的交换阶段共享一条异步轨道。
    const id2 = { local: String(sequence) }
    push(2, 'PipelineReporter', 'b', frameTime, { id2, args: { frame_reporter: {
      state: 'STATE_PRESENTED_ALL', layer_tree_host_id: 4, frame_source: 4294967296, frame_sequence: sequence,
    } } })
    push(2, 'SwapEndToPresentationCompositorFrame', 'e', frameTime + intervalUs, { id2 })
    push(2, 'PipelineReporter', 'e', frameTime + intervalUs, { id2 })
  }
  const end = frameTimes.at(-1)! - 1
  push(1, 'table:begin:测试', 'I', 10, { cat: 'blink.user_timing' })
  push(1, 'table:end:测试', 'I', end, { cat: 'blink.user_timing' })
  if (moving) {
    push(1, 'table:motion:start:测试:0', 'I', 10)
    push(1, 'table:motion:end:测试:0', 'I', end)
  }
  return events
}

test('同一120Hz源端点有123微秒相位差且仅在合成线程呈现，89个连续周期仍有完整证据', () => {
  const times = Array.from({ length: 90 }, (_, i) => Math.round(i * 1_000_000 / 120))
  times[89] += 123
  const [phase] = inspectTrace(createTrace(times))
  const [motion] = phase.motions
  assert.equal(phase.presentations, 0)
  assert.equal(motion.at120Hz, true)
  assert.deepEqual(motion.cadence.intervalsUs, [8333])
  assert.deepEqual(motion.missed, [])
  assert.deepEqual(motion.missingStarts, [])
  assert.deepEqual(motion.cadence.sequenceGaps, [])
})

test('每槽均完整呈现也不能把119、90或60Hz认作120Hz', () => {
  assert.equal(isAtLeast120Hz(120000, 1001), false)
  assert.equal(isAtLeast120Hz(120, 1), true)
  assert.equal(isAtLeast120Hz(120, 0), false)
  for (const hz of [119, 90, 60]) {
    const intervalUs = Math.floor(1_000_000 / hz)
    const times = Array.from({ length: 5 }, (_, i) => i * intervalUs)
    const [motion] = inspectTrace(createTrace(times, intervalUs))[0].motions
    assert.equal(motion.at120Hz, false)
    assert.deepEqual(motion.missed, [])
  }
})

test('缺少唯一的同线程、同序号和同帧时刻的源周期，或合成来源不唯一，不能证实刷新率', () => {
  const events = createTrace([0, 8333, 16666, 24999])
  const scheduler = events.find(e => e.name === 'Scheduler::BeginFrame' && e.args.args?.sequence_number === 1)!
  const rest = events.filter(e => e !== scheduler)
  for (const candidates of [[], [scheduler, scheduler], [{ ...scheduler, tid: 3 }],
    [{ ...scheduler, args: { args: { ...scheduler.args.args!, frame_time_us: 8334 } } }]]) {
    const [motion] = inspectTrace([...rest, ...candidates])[0].motions
    assert.equal(motion.at120Hz, false)
    assert.deepEqual(motion.cadence.invalidPeriods, [1])
  }
  const frame = events.find(e => e.args.frame_reporter?.frame_sequence === 1)!.args.frame_reporter!
  frame.frame_source++
  assert.equal(inspectTrace(events)[0].motions[0].at120Hz, false)
})

test('任何缺报告、缺内容、掉帧或另一轨道的交换都不能确认本帧', () => {
  const events = createTrace([0, 8333, 16666, 24999])
  const frame = events.find(e => e.args.frame_reporter?.frame_sequence === 1)!
  const swap = events.find(e => e.name === 'SwapEndToPresentationCompositorFrame' && e.id2?.local === '1')!
  for (const replacement of [
    events.filter(e => e !== frame), events.filter(e => e !== swap),
    events.map(e => e === swap ? { ...e, id2: { local: '其他轨道' } } : e),
    events.map(e => e === frame ? { ...e, args: { frame_reporter: { ...e.args.frame_reporter!, has_missing_content: true } } } : e),
    events.map(e => e === frame ? { ...e, args: { frame_reporter: { ...e.args.frame_reporter!, state: 'STATE_DROPPED' } } } : e),
  ]) assert.deepEqual(inspectTrace(replacement)[0].motions[0].missed, [1])
})

test('重叠任务只计一次，首尾完整槽工作及运动中缺失的刷新槽都被记录', () => {
  const events = createTrace([0, 8333, 16666, 24999, 33332])
  events.push({ pid: 10, tid: 1, name: 'ThreadControllerImpl::RunTask', ph: 'X', ts: 25010, dur: 8230, args: {} })
  const [phase] = inspectTrace(events)
  assert.deepEqual(phase.overBudget.map(frame => frame.ms), [8.27, 8.23])
  assert.equal(phase.busy.max, 8.27)
  const [gap] = inspectTrace(events.filter(e => e.name !== 'BeginFrame' || e.args.frameSeqId !== 2))
  assert.deepEqual(gap.motions[0].missingStarts, [16.666])
  assert.deepEqual(gap.motions[0].cadence.sequenceGaps, [3])
})

test('静止操作超过8ms仅作诊断', () => {
  const [phase] = inspectTrace(createTrace([0, 8333, 16666, 24999], 8333, false))
  assert.ok(phase.overBudget.length > 0)
  assert.deepEqual(phase.motions, [])
})
