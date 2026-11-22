/**
 * 一次读取接管的固定执行范围。
 * 业务函数只求值一次；原生 getter 接管 Promise 与 NotReady 的等待和恢复。
 */
import {
  createSignal,
  getObserver,
  isDisposed,
  NotReadyError,
  runWithOwner,
  untrack,
  type Accessor,
  type Owner,
} from 'solid-js'
import { isPromiseLike, readPromise } from './promise-like'
import { isState, stateNode } from './state-node'

/**
 * 同一个登记项保存成功结果或原错误，原生恢复不重放业务函数。
 */
export type StateUpdate = {
  run(previous: any): unknown
  outcome?: { value: unknown } | { error: unknown }
  selected?: StateRange
}

/**
 * 范围对外只交付严格值、完成前缀或声明实体，不暴露游标和推进函数。
 */
export type StateRange = {
  read: Accessor<unknown>
  readPrefix(): boolean
  readSource(): unknown
  readonly finished: boolean
}

/**
 * 宿主只处理有效范围的提交资格，范围不访问宿主业务状态。
 */
type RangeOptions = {
  owner: Owner | null
  previous?: StateRange
  begin?: Accessor<unknown>
  progress(range: StateRange, value: unknown, source: unknown): void
}

/**
 * 接管已经选定的步骤、前项和起点，所有执行进度归这个范围独占。
 * 构造原生读端时不消费步骤，首次读取才开始推进。
 */
export function createStateRange(
  updates: StateUpdate[],
  start: unknown,
  options: RangeOptions,
): StateRange {
  let previous = options.previous,
    begin = options.begin
  let cursor = 0,
    value = start,
    source: unknown
  let started = false,
    finished = false,
    claimed = false
  let failure: { error: unknown } | undefined

  /**
   * 在范围内部推进，末项声明查询保留原实体，其余读取展开到完成值。
   */
  function advance(raw: boolean): unknown {
    if (!started) {
      if (begin) {
        const initial = begin()
        updates.unshift({ run: () => initial, outcome: { value: initial } })
        begin = undefined
      }
      value = previous ? previous.read() : start
      previous = undefined
      start = undefined
      started = true
    }
    while (cursor < updates.length) {
      const update = updates[cursor]
      if (!update.outcome) {
        try {
          update.outcome = {
            value: untrack(() =>
              runWithOwner(
                options.owner && !isDisposed(options.owner)
                  ? options.owner
                  : null,
                () => update.run(value),
              ),
            ),
          }
        } catch (error) {
          update.outcome = { error }
        }
      }
      if ('error' in update.outcome) {
        failure = update.outcome
        throw failure.error
      }
      source = update.outcome.value
      if (raw && cursor === updates.length - 1) return source
      try {
        if (isState(source)) {
          update.selected ??= stateNode(source).capture()
          value = update.selected ? update.selected.read() : source._read()
        } else if (isPromiseLike(source)) {
          const pending = source
          value = getObserver()
            ? readPromise(pending)
            : runWithOwner(null, () => readPromise(pending))
        } else value = source
      } catch (error) {
        if (!(error instanceof NotReadyError)) failure = { error }
        throw error
      }
      cursor++
      options.progress(range, value, source)
    }
    if (!finished) {
      finished = true
      updates.length = 0
      cursor = 0
    }
    return value
  }

  const read = runWithOwner(
    null,
    () => createSignal(() => advance(false), { lazy: true })[0],
  )
  const range: StateRange = {
    read,
    get finished() {
      return finished
    },
    /**
     * 推进可完成前缀并报告首次展示接管，业务失败原样传播，原生等待留在范围内。
     */
    readPrefix() {
      const first = !claimed
      claimed = true
      try {
        advance(false)
      } catch (error) {
        if (failure) throw failure.error
        if (!(error instanceof NotReadyError)) throw error
      }
      return first
    },
    /**
     * 声明查询与值读取共用步骤结果，末项 State 或 Promise 不在这里解包。
     */
    readSource() {
      advance(true)
      return source
    },
  }
  return range
}
