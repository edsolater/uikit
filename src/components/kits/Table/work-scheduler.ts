/**
 * Table 已发布的内容和等待执行的行列任务。
 *
 * 原生滚动开始时保留已经交付的画面。停稳后，先按最新输入选择需要的项，
 * 窗口内仍需要的任务从已挂载的进度继续，退出窗口的项不再提交。
 */
import { task, type TaskResult } from '@edsolater/fnkit'
import { createMemo, createState, getOwner, onCleanup, runWithOwner, untrack, val, type State } from '@/foundation'

/** 一项窗口工作的业务身份，以及在当前 Solid 列表上提交它的动作。 */
export interface TableItemWork {
  /** 窗口重算时用业务键接续同类别的在途执行。 */
  key: string | symbol
  /** 标记需要优先、或只能在空闲时交付的窗口任务。 */
  kind?: 'structure' | 'visible' | 'reserve'
  /**
   * 发布当前任务的结果。
   * @returns 返回 continue 时，下个检查点后继续处理同一项
   */
  publish(): 'continue' | void
}

/** 读端失效后，按当前可见性重新排队的发布任务。 */
type PublicationWork = TableItemWork & {
  /**
   * 读取当前调度优先级。
   * @returns 数值越小越优先，0 最优先
   */
  priority(): number
}

/** 当前等待浏览器放行的任务，重新规划后可以接续同键同类的新动作。 */
type RunningWork = {
  work: TableItemWork
  execution: TaskResult<void>
}

/**
 * 独立拥有本表的滚动状态；不暂停相邻表格或格内组件自己的交互。
 * @param planWindow - 生成窗口任务
 * @param isVirtual - 是否启用虚拟化
 * @returns 本表独立的任务调度器
 * @example
 * createWorkScheduler(planWindow, isVirtual) // 滚动时只暂停本表任务
 */
export function createWorkScheduler(planWindow: () => Iterable<TableItemWork>, isVirtual: () => boolean = () => true) {
  /** 只有已经发生输入变化的读端才需要在停滚后重新交付。 */
  const dirty = new Map<TableItemWork['key'], PublicationWork>()
  /** 本宿主已发生真实位移，仍未收到本次原生滚动结束。 */
  let moving = false
  /** 离开表格时连等待停滚的执行也须取消。 */
  let disposed = false
  /** 多个来源在同轮失效时只重选一次任务。 */
  let queued = false
  /** 位置或布局变化后，在发布下一项前重算窗口。 */
  let replan = true
  /** 仅包含有界窗口内尚未结束的业务项。 */
  let window = new Map<TableItemWork['key'], TableItemWork>()
  /** 只有当前优先项预约浏览器的执行机会。 */
  let running: RunningWork | undefined

  /**
   * 为优先项启动分段发布，条件改变时由调度器重选。
   * @param work - 当前优先项
   * @returns 本次执行和可随窗口更新的任务描述
   * @example
   * running = start(next)
   * running.execution.cancel() // 在首次让出期间取消，next 不会发布
   */
  function start(work: TableItemWork): RunningWork {
    const execution = task(
      // 每次只发布当前项的一段，取消后不再发布下一段。
      async ({ canContinue }): Promise<void> => {
        const waitForIdle = work.kind === 'reserve'
        let result: ReturnType<TableItemWork['publish']>
        do {
          // 同一空闲片内也要在两次提交之间让出执行。只有预留还须等待空闲。
          await scheduler.yield()
          if (waitForIdle) await canContinue()
          // scheduler.yield 无法取消，恢复后只认本次执行的取消状态。
          if (execution.closed) return
          if (replan) break
          result = untrack(running!.work.publish)
        } while (result === 'continue')
        window.delete(work.key)
        running = undefined
        request()
      },
    )()
    void execution.error.then(error => { if (error !== undefined) throw error })
    return { work, execution }
  }

  /**
   * 在失效的读端和窗口首项之间选出本轮允许发布的任务。
   * @returns 当前优先项，无待办时返回 undefined
   * @example
   * const next = selectWork() // 没有待发布内容时得到 undefined
   */
  function selectWork() {
    let changed: PublicationWork | undefined
    let bestPriority = Infinity
    for (const group of dirty.values()) {
      const priority = group.priority()
      if (priority === 0) return group
      if (changed && priority >= bestPriority) continue
      changed = group
      bestPriority = priority
    }
    const next = window.values().next().value
    if (!changed || next?.kind === 'structure') return next
    if (next?.kind === 'visible' && bestPriority !== 1) return next
    return changed
  }

  /**
   * 合并一轮框架输入；窗口换向后优先交付最新可见区，行列进度由挂载状态保留。
   * @example
   * request() // 同一轮请求合并处理
   */
  function request() {
    if (moving || disposed || queued) return
    queued = true
    // 合并本轮调度请求，滚动时暂缓发布
    queueMicrotask(() => {
      queued = false
      if (moving || disposed) return
      // 按需重建窗口任务并安排执行
      untrack(() => {
        if (replan) {
          window = new Map(Array.from(planWindow(), item => [item.key, item]))
          replan = false
        }
        const next = selectWork()
        if (next && running?.work.key === next.key && running.work.kind === next.kind) {
          running.work = next
          return
        }
        running?.execution.cancel()
        running = next && start(next)
      })
    })
  }

  /**
   * 来源失效时，表头和业务行分别合并自己的待更新字段。一个任务唤醒该项的读端，普通表格仍同步读取。
   * 表级顺序与布局在静止时整体交付；原生滚动期间所有层都保留已发布的值。
   * 独立子组件自身创建的信号与事件仍属于其原作用域。
   * @param priority - 读取任务优先级
   * @param prepare - 发布前判断是否就绪
   * @returns 包装读取函数，让同组字段一起更新
   * @example
   * const view = publication(priority, prepare) // 用 view 包装需要一起更新的读取函数
   */
  function publication(priority: () => number, prepare?: () => boolean) {
    const owner = getOwner()
    // 未发生需要延后交付的变化时，这一项无需建立唤醒信号。
    let version: State<number> | undefined
    let delivering = false
    const group = {
      key: Symbol('Table呈现'),
      priority,
      /** 发布这一组等待更新的字段。 */
      publish() {
        dirty.delete(group.key)
        if (prepare && !prepare()) return
        delivering = true
        version?.set(n => n + 1)
        // 当前 Solid 微任务提交该行最新输入后，下一次外部变更再次申请执行。
        queueMicrotask(() => { delivering = false })
      },
    }
    onCleanup(() => { if (dirty.delete(group.key)) request() })
    return function view<T>(read: () => T) {
      // 将结果作为字段保存，避免 Solid 把作为内容来源交付的 State 当作异步 memo 自动同化。
      const published = createMemo<{ value: T } | undefined>(
      // 滚动期间保留上次结果，避免中途发布
      previous => {
        if (moving || (previous && !delivering && untrack(isVirtual) && untrack(priority) > 0)) {
          version ??= runWithOwner(owner, () => createState(0, { ownedWrite: true }))
          val(version)
          dirty.set(group.key, group)
          request()
          return previous
        }
        const value = read()
        return previous && Object.is(previous.value, value) ? previous : { value }
      })
      return () => published()?.value as T
    }
  }

  return {
    invalidate() { replan = true; request() },
    publication,
    get moving() { return moving },
    /** 首次实际位置变化后不再启动或发布下一项。 */
    pause() {
      moving = true
      running?.execution.cancel()
      running = undefined
    },
    /** 从最新窗口和已发布的行列进度继续。 */
    resume() {
      moving = false
      replan = true
      request()
    },
    /** 退出不等待停滚，直接取消待发布的工作。 */
    dispose() {
      disposed = true
      running?.execution.cancel()
      running = undefined
      dirty.clear()
    },
  }
}

/** 当前表格的挂载和内容发布调度。 */
export type WindowWork = ReturnType<typeof createWorkScheduler>

/** 按当前优先级交付一个响应式取值函数。 */
export type Publication = ReturnType<WindowWork['publication']>
