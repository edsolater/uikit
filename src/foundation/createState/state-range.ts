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
import { getCompletionReader } from './state-source'
import { isState } from './state'

/**
 * 同一个登记项保存成功结果或原错误，原生恢复不重放业务函数。
 */
export type UpdateStep = {
  /**
   * 执行这一步的更新。previous 是前一步已完成的值。
   */
  run(previous: any): unknown

  /** 更新函数首次执行留下的结果或错误，供后续读取复用。 */
  outcome?: {
    /** 更新函数返回的原始值，可能尚待解包。 */
    value: unknown
  } | {
    /** 更新函数抛出的原始错误。 */
    error: unknown
  }

  /** 步骤返回 State 时，本次选定结果的读取函数。 */
  readCompletion?: Accessor<unknown>
}

/**
 * Core 可推进到首个异步阻塞点，也可读取最终值或声明实体。游标留在范围内部。
 */
export type StateRange = {
  /** 完整范围的原生读取入口，异步未就绪时交给 Solid 等待。 */
  read: Accessor<unknown>

  /**
   * 推进可同步完成的步骤，遇到第一个异步阻塞点即停。
   */
  advanceUntilPending(): void

  /**
   * 最后一步解包前的返回值，保留 State 或 Promise 对象。
   */
  readLastStepResult(): unknown

  /** 所有已选步骤是否都已交付完成值。 */
  readonly finished: boolean
}

/**
 * 宿主只处理有效范围的提交资格，范围不访问宿主业务状态。
 */
type RangeOptions = {
  /** 宿主 State 的创建作用域，供执行步骤时使用。 */
  owner: Owner | null

  /** 必须先完成的上一段范围，其结果是这一段的起点。 */
  previous?: StateRange

  /** 可选的初始化结果入口，返回值成为首个步骤。 */
  readInitializerResult?: Accessor<unknown>

  /**
   * 每步完成时的回调，交付完成值及解包前的结果。
   */
  progress(range: StateRange, value: unknown, stepResult: unknown): void
}

/**
 * 接管已经选定的步骤、前项和起点，所有执行进度归这个范围独占。
 * 构造原生读端时不消费步骤，首次读取才开始推进。
 */
export function createStateRange(
  updates: UpdateStep[],
  start: unknown,
  options: RangeOptions,
): StateRange {
  /** 必须先完成的上一段范围。 */
  let previous = options.previous

  /** 当前范围首步的初始化结果读端。 */
  let readInitializerResult = options.readInitializerResult

  /** 下一个待完成步骤的位置。 */
  let cursor = 0

  /** 已完成前缀的值，作为下一步更新的输入。 */
  let value = start

  /** 当前步骤解包前的返回结果，可能是 State 或 Promise。 */
  let stepResult: unknown

  /** 当前范围是否已取得执行起点。 */
  let started = false

  /** 当前范围是否已完成全部步骤。 */
  let finished = false

  /** 执行中遇到的业务错误，供同步读取得到原始原因。 */
  let failure: {
    /** 本次执行失败的原始原因。 */
    error: unknown
  } | undefined

  /**
   * 在范围内部推进，末项声明查询保留原实体，其余读取展开到完成值。
   */
  function advance(result: 'value' | 'lastStepResult'): unknown {
    if (!started) {
      if (readInitializerResult) {
        /** 初始化函数的结果，作为已求值的首个步骤。 */
        const initial = readInitializerResult()

        updates.unshift({ run: () => initial, outcome: { value: initial } })
        readInitializerResult = undefined
      }
      value = previous ? previous.read() : start
      previous = undefined
      start = undefined
      started = true
    }
    while (cursor < updates.length) {
      /** 游标指向的待处理步骤。 */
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
      stepResult = update.outcome.value
      if (result === 'lastStepResult' && cursor === updates.length - 1) return stepResult
      try {
        if (isState(stepResult)) {
          update.readCompletion ??= stepResult[getCompletionReader]()
          value = update.readCompletion
            ? update.readCompletion()
            : stepResult._read()
        } else if (isPromiseLike(stepResult)) {
          /** 这一步返回、尚待读取完成值的 Promise。 */
          const pending = stepResult
          value = getObserver()
            ? readPromise(pending)
            : runWithOwner(null, () => readPromise(pending))
        } else value = stepResult
      } catch (error) {
        if (!(error instanceof NotReadyError)) failure = { error }
        throw error
      }
      cursor++
      options.progress(range, value, stepResult)
    }
    if (!finished) {
      finished = true
      updates.length = 0
      cursor = 0
    }
    return value
  }

  /** 从完整值读取路径进入的惰性 Solid 读端。 */
  const read = runWithOwner(
    null,
    () => createSignal(() => advance('value'), { lazy: true })[0],
  )

  /** 这段工作交给宿主的读端与完成状态。 */
  const range: StateRange = {
    /** 完整范围的惰性读取入口。 */
    read,

    /**
     * 返回当前范围是否已完成全部步骤。
     */
    get finished() {
      return finished
    },

    /**
     * 同步执行到完成或首次异步阻塞，业务错误交给读取方。
     */
    advanceUntilPending() {
      try {
        advance('value')
      } catch (error) {
        if (failure) throw failure.error
        if (!(error instanceof NotReadyError)) throw error
      }
    },

    /**
     * 声明查询与值读取共用步骤结果，末项 State 或 Promise 不在这里解包。
     */
    readLastStepResult() {
      advance('lastStepResult')
      return stepResult
    },
  }
  return range
}
