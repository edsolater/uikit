/**
 * State 核心负责完成值与剩余待办的严格推进、工作发布和来源观察。
 * 公共同步交付由 State 节点负责，固定片段继续自己的工作。
 */

import { isFunction } from '@edsolater/fnkit'
import { val } from './read'
import {
  createMemo,
  createRoot,
  createSignal,
  getObserver,
  getOwner,
  isEqual,
  NotReadyError,
  onCleanup,
  runWithOwner,
  untrack,
  type Accessor,
} from 'solid-js'
import { isPromiseLike } from './async/promise-like'
import { isState, type State, type StateOptions } from './state'
import {
  advanceWork,
  sourceWork,
  type StateWork,
  type PendingTask,
  type SourceTask,
} from './state-queue'
import {
  canRetryComputation,
  captureComputation,
  captureQueue,
  isFixedRead,
  queueOf,
  type QueueReader,
} from './state-consumption'

/**
 * 核心提供待办写入、声明来源查询与严格工作入口。
 * source 保留来源实体身份，与该实体当前完成值不同。
 */
type StateCore = {
  write: (source: unknown) => void

  source: Accessor<unknown>

  queue: QueueReader
}

/**
 * 严格读取任务持有的来源实体，State 推进选中的内部工作，普通值与 Promise 沿用 val。
 * State 来源首次访问时固定本任务要推进的工作，后续等待继续同一工作。
 * 固定旧工作不接管当前观察；业务函数显式 val 仍同步交付其当前完成值。
 */
export function completeSource(task: SourceTask): unknown {
  const source = task.source
  if (!untrack(() => isState(source))) return val(source)
  const reader = queueOf(source as State)
  if (!task.read) {
    const work = captureQueue(reader, reader.first)
    task.read = () => {
      reader()
      return reader.finish(work)
    }
  }
  return task.read()
}

/**
 * 新工作独立保存完成值与待办；普通值已完成，State 与 Promise 经实际消费才完成。
 * 自身已有完成值优先；首次转换只借来源现成值，不为取初值运行算法。
 * hasValue 区分合法 undefined 与尚无完成值。
 */
function makeWork(
  source: unknown,
  previous?: StateWork,
  pending?: PendingTask[],
): StateWork {
  const known =
    !pending && untrack(() => !isState(source) && !isPromiseLike(source))
  const completed = known
    ? undefined
    : previous?.hasValue
      ? previous
      : runWithOwner(null, () =>
          isState(source) ? queueOf(source)() : previous,
        )
  return {
    source,
    value: known ? source : completed?.value,
    hasValue: known || completed?.hasValue === true,
    pending: pending ?? (known ? [] : [{ source }]),
  }
}

/**
 * 组织来源发布、本地写入与完成值交付，更新只登记待办，读取才推进。
 * 普通值不建立原生来源计算；函数来源的观察归创建作用域，短期消费者退出不销毁共享来源。
 */
export function createStateCore(
  initial: unknown,
  options: StateOptions<unknown>,
  map?: (value: any) => unknown,
): StateCore {
  const owner = getOwner()
  const input = untrack(() => isState(initial)) ? (initial as State) : undefined

  const upstream = input && queueOf(input)
  const compute =
    !upstream && untrack(() => isFunction(initial))
      ? (initial as () => unknown)
      : undefined

  let stopReading: (() => void) | undefined
  let stopResult: (() => void) | undefined
  let stopReturned: (() => void) | undefined
  let returnedSource: State | undefined
  let observedSource: unknown
  if (owner)
    onCleanup(() => {
      stopReading?.()
      stopResult?.()
      stopReturned?.()
    })

  let inherited: StateWork | undefined

  let inheritedResult: StateWork

  let pendingPublication: { work: StateWork } | undefined

  const [signal, set] = upstream
    ? createSignal(
        () => {
          const previous = pendingPublication?.work ?? inheritedResult
          pendingPublication = undefined
          const next = upstream()
          if (next === inherited) return { work: inheritedResult }
          stopResult?.()
          stopResult = undefined
          observedSource = undefined
          inherited = next
          return {
            work: (inheritedResult = map
              ? mappedQueue(previous)
              : makeWork(input, previous)),
          }
        },
        { name: options.name, ownedWrite: options.ownedWrite, sync: true },
      )
    : createSignal(
        { work: compute ? defer() : makeWork(initial) },
        { name: options.name, ownedWrite: options.ownedWrite },
      )
  let first = true
  let publicationView: Accessor<{ work: StateWork }> | undefined

  let preview:
    | { committed: { work: StateWork }; selected: { work: StateWork } }
    | undefined

  const observed =
    options.unobserved &&
    createSignal(undefined, { unobserved: options.unobserved })[0]

  /**
   * 读取原生工作发布；首读已选中尚未提交的本地工作时，同轮消费沿用该预览。
   * 只选择工作，不执行算法；提交交接不应让同一份工作重复失效。
   */
  function publication() {
    const committed = signal()
    if (
      preview &&
      (preview.committed === committed || preview.selected === committed)
    )
      return preview.selected
    preview = undefined
    return committed
  }
  /**
   * 有未提交首读预览且处在真实原生观察中时，按需建立发布选择计算。
   * 普通值不建立此计算；原生提交前后的同一发布身份不会成为新业务工作。
   */
  const queue: QueueReader = () => {
    if (preview && !publicationView && getObserver()) {
      publicationView = runWithOwner(owner, () =>
        createMemo(publication, {
          loadingValue: preview!.selected,
          sync: true,
        }),
      )
    }
    return (publicationView ?? publication)().work
  }

  queue.finish = finish
  queue.first = select
  queue.observe = observeUpstream

  /**
   * 首次选择当下本地发布；元数据查询脱离当前原生执行快照，不执行来源算法。
   * 后续读取沿原生队列发布，同轮保留首读预览。
   */
  function select(): StateWork {
    if (!first) return queue()
    first = false
    const committed = runWithOwner(null, signal)
    if (pendingPublication && pendingPublication !== committed)
      preview = { committed, selected: pendingPublication }
    return queue()
  }

  /**
   * 严格推进一份工作；固定片段止于推进，不接管当前观察。
   * 当前结果按来源实体持续观察，同实体的新工作不重建观察。
   * 原始工厂返回源由自己的生命周期观察，不重复安装结果观察。
   */
  function finish(node: StateWork) {
    try {
      return advanceWork(node, completeSource)
    } finally {
      if (!isFixedRead()) {
        if (compute && !stopReading) startReading(node)
        const source = node.source
        if (source !== observedSource) {
          stopResult?.()
          observedSource = source
          stopResult =
            isState(source) && source !== returnedSource
              ? observeSourceWork(queueOf(source), () =>
                  innerRecord(makeWork(source)),
                )
              : undefined
        }
      }
    }
  }

  /**
   * 把成功工厂返回的 State 当作持续来源，而不是工厂函数体的输入依赖。
   * 返回实体变化只登记该实体的新工作，不重放成功工厂；本地覆盖不销毁原始返回源。
   * 工厂自身真实输入换源时释放旧返回源观察；与当前结果同源时由此处唯一观察。
   */
  function observeReturned(source: unknown) {
    stopReturned?.()
    stopReturned = undefined
    returnedSource = untrack(() => isState(source))
      ? (source as State)
      : undefined
    if (!returnedSource) return
    if (returnedSource === observedSource) {
      stopResult?.()
      stopResult = undefined
    }
    const get = queueOf(returnedSource)
    observeInput(get)
    stopReturned = observeSourceWork(get, () => {
      stopResult?.()
      stopResult = undefined
      observedSource = undefined
      innerRecord(makeWork(source))
    })
  }

  /**
   * 观察单一来源的工作身份，不消费来源算法；基准在观察自身的原生作用域中建立。
   * 首轮只记录基准，后续工作换版才通知；返回源与当前结果各自保留独立生命周期。
   */
  function observeSourceWork(get: QueueReader, onChange: () => void) {
    return runWithOwner(owner, () =>
      createRoot(dispose => {
        let consumed: StateWork | undefined
        createMemo(
          () => {
            const next = get.first()
            if (consumed && next !== consumed) onChange()
            consumed = next
          },
          { sync: true },
        )
        return dispose
      }),
    )
  }

  /**
   * 实际消费时建立本次来源的原生计算，来源与等待留在这次作用域中。
   * 未完成来源的已访问输入仍为同一版本时继续原工作；成功来源失效只登记新待办。
   * 失败沿原生错误机制唤醒消费者；返回 State 作为来源继续观察。
   * 读取端经过原生 accessor，等待与失败由 Solid 交接，未跟踪读取也能恢复。
   */
  function startReading(work: StateWork) {
    stopReading?.()
    let native!: Accessor<{ source: unknown }>
    stopReading = runWithOwner(owner, () =>
      createRoot(dispose => {
        native = createMemo<{ source: unknown }>(previous => {
          if (previous || !canRetryComputation(work)) {
            stopResult?.()
            stopResult = undefined
            observeReturned(undefined)
            observedSource = undefined
            innerRecord(defer())
            return new Promise<never>(() => {})
          }
          queue.observe = observeUpstream
          const source = captureComputation(work, compute!, observeInput)
          observeReturned(source)
          return { source }
        })
        return dispose
      }),
    )
    return () => native().source
  }

  /**
   * 待办在首次消费时取得来源，成功返回的 Promise 或 State 留给后续来源步骤完成。
   * 挂起重试继续同一份工作，成功工厂不重放；固定旧片段只推进捕获的计算。
   */
  function defer(): StateWork {
    let read: (() => unknown) | undefined
    const work = makeWork(undefined, undefined, [
      {
        run() {
          if (isFixedRead()) return captureComputation(work, compute!)
          read ??= startReading(work)
          return read()
        },
      },
    ])
    return work
  }

  /**
   * 先完成显式上游，再于 untrack 中执行 mapper；返回 State 或 Promise 继续作为来源完成。
   * 首次推进固定上游工作，等待恢复复用它；新上游发布另建映射工作。
   * 映射创建的节点归当前 State 创建作用域，旧片段不安装当前来源观察。
   */
  function mappedQueue(previous?: StateWork): StateWork {
    const work = makeWork(undefined, previous, [{ run }])
    let selected: StateWork | undefined

    /**
     * 首次尚无映射值时可先映射上游现成的完成值；上游仍有待办则追加严格后继。
     * 已有映射完成值时不重复映射旧输入；片段始终等待后继全部完成。
     */
    function run() {
      selected ??= untrack(upstream!.first)
      if (!isFixedRead()) inherited = selected
      let value: unknown
      try {
        value = upstream!.finish(selected)
      } catch (error) {
        if (
          !(error instanceof NotReadyError) ||
          work.hasValue ||
          !selected.hasValue
        )
          throw error
        value = selected.value
        work.pending.push({ run })
      }
      return runWithOwner(owner, () => map!(value))
    }
    return work
  }

  /**
   * 沿显式来源传递真实消费者，保留最后消费者退出时的原生 unobserved 行为。
   */
  function observeUpstream() {
    observed?.()
    upstream?.observe()
  }

  /**
   * 仅组合实际读取来源的消费者生命周期，不观察失效、不建立额外依赖计算。
   */
  function observeInput(get: QueueReader) {
    const observe = queue.observe
    queue.observe = () => {
      observe()
      get.observe()
    }
  }

  /**
   * 发布来源交回的新工作，撤销被覆盖本地待办，沿用当前已完成值。
   * 发布本次工作封套，完成值仍由工作自己保存。
   */
  function innerRecord(node: StateWork) {
    pendingPublication = undefined
    runWithOwner(null, () =>
      set(publication => {
        const previous = publication.work
        if (!node.hasValue && previous.hasValue) {
          node.value = previous.value
          node.hasValue = true
        }
        return { work: node }
      }),
    )
  }

  /**
   * 相对更新保留前置工作，直接来源替换旧待办；写入本身不执行用户算法。
   * 只有已知值参与写入阶段 equals，不能为比较提前消费来源。
   */
  function write(source: unknown) {
    set(publication => {
      const previous = publication.work
      let nextWork: StateWork
      if (isFunction(source)) {
        nextWork = makeWork(undefined, previous, [
          { prefix: previous },
          { run: value => untrack(() => source(value)) },
        ])
      } else {
        const equals = options.equals ?? isEqual
        const known = !isState(source) && !isPromiseLike(source)
        if (
          equals &&
          !previous.pending.length &&
          previous.hasValue &&
          known &&
          equals(previous.value, source)
        )
          return publication
        nextWork = makeWork(source, previous)
      }
      return (pendingPublication = { work: nextWork })
    })
  }

  /**
   * 查询声明实体，只推进必要前置步骤，不解包最终来源，保留 State 来源身份。
   */
  function source() {
    const node = captureQueue(queue, select)
    return sourceWork(node, completeSource)
  }

  return { write, source, queue }
}
