/**
 * Table 已发布的内容和等待执行的行列任务。
 *
 * 原生滚动开始时保留已经交付的画面。停稳后，先按最新输入选择需要的项，
 * 仍然有效的执行从检查点继续；已经退出窗口的项不再提交。
 */
import { task, type TaskResult } from '@edsolater/fnkit'
import { createMemo, createState, getOwner, onCleanup, runWithOwner, untrack, val, type State } from '@/foundation'

/** 一项窗口工作的业务身份，以及在当前 Solid 列表上提交它的动作。 */
export interface TableItemWork {
  /** 窗口重算时用业务键找到仍然需要的同一次执行。 */
  key: string | symbol
  /** 旧身份退场和新坐标系生效必须先于对应格子的正文。 */
  structure?: boolean
  /** 可见项优先于预留。 */
  visible?: boolean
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
  /** 业务窗口只保留尚需发布的动作。位置和布局变化后按键更新，不重启仍有用的执行。 */
  let replan = true
  /** 仅包含有界窗口内尚未结束的业务项。 */
  let window = new Map<TableItemWork['key'], TableItemWork>()
  /** 当前允许交付的业务项；它可以在检查点暂时让位给新的可见区。 */
  let selected: TableItemWork | undefined
  /** 分开保存任务执行及其继续机会，换向时保留交集任务。 */
  const executions = new Map<TableItemWork['key'], {
    execution: TaskResult<void>
    turn?: PromiseWithResolvers<void>
  }>()

  /** 每次执行属于一个业务项。浏览器空闲不代表表格已停滚，发布前还需轮到当前项。 */
  const run = task(
  // 等待调度许可，分段发布当前任务
  async (control, key: TableItemWork['key']) => {
    for (;;) {
      await control.canContinue()
      const pending = executions.get(key)
      if (!pending || disposed || pending.execution.closed) return
      if (moving || replan || selected?.key !== key) {
        await (pending.turn ??= Promise.withResolvers<void>()).promise
        continue
      }
      // canContinue 可以复用同一空闲片。已提交一格时另让出真实浏览器任务，给框架提交和原生输入一次机会。
      if (untrack(selected.publish) === 'continue') {
        await scheduler.yield()
        continue
      }
      executions.delete(key)
      window.delete(key)
      selected = undefined
      request()
      return
    }
  })

  /**
   * 在失效的读端和窗口首项之间选出本轮允许发布的任务。
   * @returns 当前优先项，无待办时返回 undefined
   * @example
   * selected = selectWork() // 在不收集依赖的调度阶段选择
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
    if (!changed || next?.structure) return next
    if (next?.visible && bestPriority !== 1) return next
    return changed
  }

  /**
   * 合并一轮框架输入；窗口换向只取消已经退出的工作，交集任务保留原检查点。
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
        selected = selectWork()
        for (const [key, pending] of executions) {
          if (window.has(key) || dirty.has(key)) continue
          executions.delete(key)
          pending.execution.cancel()
          pending.turn?.resolve()
        }
        if (!selected) return
        const key = selected.key
        const pending = executions.get(key)
        if (pending) {
          pending.turn?.resolve()
          pending.turn = undefined
        } else {
          const execution = run(key)
          executions.set(key, { execution })
          void execution.error.then(error => { if (error !== undefined) throw error })
        }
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
    pause() { moving = true },
    /** 最新窗口先与在途项对账，随后让仍有效的执行继续。 */
    resume() {
      moving = false
      replan = true
      request()
    },
    /** 退出不等待停滚；放开等待的协程并取消未交付的工作。 */
    dispose() {
      disposed = true
      for (const pending of executions.values()) {
        pending.execution.cancel()
        pending.turn?.resolve()
      }
      executions.clear()
      dirty.clear()
    },
  }
}

/** 当前表格的挂载和内容发布调度。 */
export type WindowWork = ReturnType<typeof createWorkScheduler>

/** 按当前优先级交付一个响应式取值函数。 */
export type Publication = ReturnType<WindowWork['publication']>
