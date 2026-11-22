/**
 * State 的实际读取上下文。
 * 来源函数只记录自己已经访问的工作，交接真实消费者生命周期；Solid 负责依赖追踪与等待。
 * slice 只固定入口工作，不持有全图输入表。
 */
import { getOrInsert } from '@edsolater/fnkit'
import { NotReadyError, untrack, getObserver, type Accessor } from 'solid-js'
import type { State } from './state'
import type { StateWork } from './state-queue'

/** State 的内部工作入口，不执行算法或保存另一份结果。 */
export const stateQueue = Symbol('StateQueue')

/** 选择当前工作、严格推进和交接真实消费者，各自保留单一入口。 */
export type QueueReader = Accessor<StateWork> & {
  finish: (work: StateWork) => unknown
  first: Accessor<StateWork>
  observe: () => void
}

/** 来源计算自身实际访问的工作；输入版本用于等待重试，不记录订阅边。 */
type ReadContext = {
  work: StateWork
  inputs?: Map<QueueReader, StateWork>
  observer: ReturnType<typeof getObserver>
  observeInput?: (reader: QueueReader) => void
}
let reading: ReadContext | undefined
let fixed = false

/** 仅未完成的来源计算共享输入；成功或失败即退出，切片不登记在这里。 */
const requests = new WeakMap<StateWork, ReadContext>()

/** 取得 State 的内部工作入口，不消费值。 */
export function queueOf(node: State) {
  return (node as State & { [stateQueue]: QueueReader })[stateQueue]
}

/** 来源读直接推进工作，复用当前原生观察，不经过公开值的相等判断。 */
export function isSourceRead(observer: ReturnType<typeof getObserver>) {
  return reading !== undefined && reading.observer === observer
}

/** 固定旧工作期间不改选已访问输入，也不接管当前节点观察。 */
export function isFixedRead() {
  return fixed
}

/** 选择当前工作；来源计算记录自己的首次访问，旧工作重试复用它。 */
export function captureQueue(
  reader: QueueReader,
  select: Accessor<StateWork> = reader,
): StateWork {
  if (!reading) return select()
  if (!fixed && reading.observer === getObserver()) reading.observeInput?.(reader)
  const inputs = reading.inputs ??= new Map<QueueReader, StateWork>()
  requests.set(reading.work, reading)
  if (fixed) return getOrInsert(inputs, reader, select)
  const selected = select()
  if (!inputs.has(reader)) inputs.set(reader, selected)
  return selected
}

/**
 * 同一次来源执行统一交接生命周期与已访问输入，退出时恢复外层读取。
 * 来源读直接推进工作，复用原生观察；没有 State 输入时不创建捕获表。
 * 未完成计算重试自己的输入，成功或业务失败后释放登记，不合并其他请求的全表。
 */
export function captureComputation<T>(
  work: StateWork,
  compute: () => T,
  observeInput?: (reader: QueueReader) => void,
): T {
  const parent = reading
  reading = requests.get(work) ?? { work, observer: getObserver(), observeInput }
  reading.observer = getObserver()
  try {
    const source = compute()
    requests.delete(work)
    return source
  } catch (error) {
    if (!(error instanceof NotReadyError)) requests.delete(work)
    throw error
  } finally {
    reading = parent
  }
}

/** 已访问输入仍为原工作时继续原计算，换版则交回新待办。 */
export function canRetryComputation(work: StateWork): boolean {
  const inputs = requests.get(work)?.inputs
  if (inputs)
    for (const [reader, selected] of inputs)
      if (untrack(reader) !== selected) return false
  return true
}

/**
 * 片段只持有首次选中的入口工作；每份任务自行保留需要继续的来源工作。
 * 当前入口换版后，旧片段只推进原工作，不安装当前观察；原生读取负责等待唤醒。
 */
export function captureWork(reader: QueueReader) {
  let original: StateWork | undefined
  return () => {
    const current = reader()
    if (!original) {
      original = untrack(reader.first)
      return reader.finish(original)
    }
    const previous = fixed
    fixed ||= current !== original
    try {
      return reader.finish(original)
    } finally {
      fixed = previous
    }
  }
}
