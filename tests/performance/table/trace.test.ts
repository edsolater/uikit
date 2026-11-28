/** 用已知的真实时钟边界检验门禁本身，包括输入发生在第一个样本前的情况。 */
import { test } from 'vitest'
import assert from 'node:assert/strict'
import { has120Hz, inspectTrace, missedSlots, type TraceEvent } from './trace'

test('120Hz 的正常刷新周期可通过，60Hz 不能作为合格环境', () => {
  assert.equal(has120Hz([8.3, 8.4, 8.3]), true)
  assert.equal(has120Hz(Array(30).fill(1000 / 119)), false)
  assert.equal(has120Hz([16.7, 16.6, 16.7]), false)
  assert.equal(missedSlots([8.3, 8.4, 16.7]).length, 1)
})

test('重叠任务只计一次，首槽和末槽的工作、缺少呈现报告的活动槽都能拒绝', () => {
  const events: TraceEvent[] = []
  const push = (tid: number, name: string, ph: string, ts: number, extra: Partial<TraceEvent> = {}) => events.push({ pid: 10, tid, name, ph, ts, args: {}, ...extra })
  for (const [i, name] of ['CrRendererMain', 'Compositor', 'CrGpuMain', 'VizCompositorThread'].entries()) {
    push(i + 1, 'thread_name', 'M', 0, { args: { name } })
    push(i + 1, 'ThreadControllerImpl::RunTask', 'X', 20, { dur: i === 0 ? 8270 : 300 })
  }
  for (let i = 0; i < 5; i++) push(2, 'BeginFrame', 'I', i * 8333, { args: { layerTreeId: 4, frameSeqId: i } })
  push(1, 'table:begin:纵滚', 'I', 10, { cat: 'blink.user_timing' })
  push(1, 'table:end:纵滚', 'I', 26000, { cat: 'blink.user_timing' })
  push(1, 'ThreadControllerImpl::RunTask', 'X', 25010, { dur: 8230 })
  push(2, 'PipelineReporter', 'b', 0, { id2: { local: '0x1' }, args: { frame_reporter: {
    state: 'STATE_PRESENTED_ALL', layer_tree_host_id: 4, frame_sequence: 0,
  } } })
  push(2, 'PipelineReporter', 'e', 8333, { id2: { local: '0x1' } })
  push(1, 'AnimationFrame::Presentation', 'n', 8333)
  push(2, 'SwapEndToPresentationCompositorFrame', 'e', 8333)
  push(1, 'table:motion:start:纵滚:0', 'I', 10)
  push(1, 'table:motion:end:纵滚:0', 'I', 26000)
  const [phase] = inspectTrace(events)
  assert.equal(phase.busy.max, 8.27)
  assert.equal(phase.overBudget.length, 2)
  assert.deepEqual(phase.motions[0].missed, [1, 2, 3])
  const [gap] = inspectTrace(events.filter(e => e.name !== 'BeginFrame' || e.args.frameSeqId !== 2))
  assert.deepEqual(gap.motions[0].missingStarts, [16.666])
})

test('静止操作超过8ms仅作诊断，不能冒充滚动漏帧', () => {
  const events: TraceEvent[] = []
  const push = (tid: number, name: string, ph: string, ts: number, extra: Partial<TraceEvent> = {}) => events.push({ pid: 10, tid, name, ph, ts, args: {}, ...extra })
  for (const [i, name] of ['CrRendererMain', 'Compositor', 'CrGpuMain', 'VizCompositorThread'].entries()) {
    push(i + 1, 'thread_name', 'M', 0, { args: { name } })
    push(i + 1, 'ThreadControllerImpl::RunTask', 'X', 20, { dur: i === 0 ? 25000 : 300 })
  }
  for (let i = 0; i < 5; i++) push(2, 'BeginFrame', 'I', i * 8333, { args: { layerTreeId: 4, frameSeqId: i } })
  push(1, 'table:begin:静止更新', 'I', 10, { cat: 'blink.user_timing' })
  push(1, 'table:end:静止更新', 'I', 26000, { cat: 'blink.user_timing' })
  push(2, 'PipelineReporter', 'b', 0, { id2: { local: '0x1' }, args: { frame_reporter: {
    state: 'STATE_PRESENTED_ALL', layer_tree_host_id: 4, frame_sequence: 0,
  } } })
  push(2, 'PipelineReporter', 'e', 8333, { id2: { local: '0x1' } })
  push(1, 'AnimationFrame::Presentation', 'n', 8333)
  push(2, 'SwapEndToPresentationCompositorFrame', 'e', 8333)
  const [phase] = inspectTrace(events)
  assert.ok(phase.overBudget.length > 0)
  assert.deepEqual(phase.motions, [])
})

test('合成报告全部完整仍须达到120Hz，90Hz不能借宽松漏槽判断通过', () => {
  const events: TraceEvent[] = []
  const push = (tid: number, name: string, ph: string, ts: number, extra: Partial<TraceEvent> = {}) => events.push({ pid: 10, tid, name, ph, ts, args: {}, ...extra })
  for (const [index, name] of ['CrRendererMain', 'Compositor', 'CrGpuMain', 'VizCompositorThread'].entries()) {
    push(index + 1, 'thread_name', 'M', 0, { args: { name } })
    push(index + 1, 'ThreadControllerImpl::RunTask', 'X', 20, { dur: 100 })
  }
  for (let index = 0; index < 5; index++) {
    push(2, 'BeginFrame', 'I', index * 11111, { args: { layerTreeId: 4, frameSeqId: index } })
    push(2, 'PipelineReporter', 'b', index * 11111, { id2: { local: String(index) }, args: { frame_reporter: {
      state: 'STATE_PRESENTED_ALL', layer_tree_host_id: 4, frame_sequence: index,
    } } })
    push(2, 'PipelineReporter', 'e', (index + 1) * 11111, { id2: { local: String(index) } })
    push(1, 'AnimationFrame::Presentation', 'n', (index + 1) * 11111)
    push(2, 'SwapEndToPresentationCompositorFrame', 'e', (index + 1) * 11111)
  }
  push(1, 'table:begin:滚动', 'I', 10, { cat: 'blink.user_timing' })
  push(1, 'table:end:滚动', 'I', 40000, { cat: 'blink.user_timing' })
  push(1, 'table:motion:start:滚动:0', 'I', 10)
  push(1, 'table:motion:end:滚动:0', 'I', 40000)
  const [phase] = inspectTrace(events)
  assert.deepEqual(phase.motions[0].missed, [])
  assert.deepEqual(phase.motions[0].missingStarts, [])
  assert.equal(phase.motions[0].at120Hz, false)
})
