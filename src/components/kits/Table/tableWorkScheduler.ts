/**
 * Table 虚拟窗口的分片调度。
 *
 * 到达预渲染边界时优先补格，浏览器空闲时继续预建和回收。
 * 每次真实挂载或销毁后先让框架完成提交，再判断本帧能否继续。
 */

/** 一次窗口工作可能补好一个格子、回收一个旧作用域，或已覆盖全部目标。 */
type TableWorkResult = 'built' | 'recycled' | 'settled'

/** 当前浏览器的任务队列，可按优先级让出主线程并取消尚未执行的任务。 */
const browserScheduler = (globalThis as typeof globalThis & {
  scheduler: {
    postTask(task: () => void, options: { priority: 'user-blocking' | 'background'; signal: AbortSignal }): Promise<void>
  }
}).scheduler

/**
 * 为一张 Table 安排窗口工作。每次运行前确认仍处于虚拟模式，并按当时的窗口只处理一项。
 * 边界补建与空闲工作可分别唤醒，销毁时取消本表所有排队任务。
 */
export function createTableWorkScheduler(isVirtual: () => boolean, runOne: () => TableWorkResult) {
  /** 作用域退出后，浏览器取消尚未开始的任务。 */
  const lifetime = new AbortController()
  /** 已申请的空闲机会，同一次机会只排一份。 */
  let idle = 0
  /** 边界与空闲同时唤醒时，确保只有一个格子任务待执行。 */
  let queued = false
  /** 有可见格待补时，提高下一项任务的优先级。 */
  let urgent = false
  /** 本片截止时间包含前一格产生的框架提交开销。 */
  let sliceEnd = 0
  /** 同一次空闲机会中最多占用 3ms。 */
  let idleEnd = 0
  /** 紧急工作本帧超支时，等下一帧再补。 */
  let nextFrame = 0

  /**
   * 按当前优先级进入另一项浏览器任务。仅忽略本表退出时取消的待办。
   */
  function post(task: () => void) {
    void browserScheduler.postTask(task, {
      priority: urgent ? 'user-blocking' : 'background',
      signal: lifetime.signal,
    }).catch(error => {
      if (!lifetime.signal.aborted || error !== lifetime.signal.reason) throw error
    })
  }

  /**
   * 安排一次空闲补建机会；剩余预算太小时交还主线程。
   */
  function requestIdle() {
    if (idle || lifetime.signal.aborted || !isVirtual()) return
    idle = requestIdleCallback(deadline => {
      idle = 0
      /** 同一次空闲机会里，浏览器允许本表借用的时间。 */
      const remaining = deadline.timeRemaining()
      if (remaining < 0.3) return requestIdle()
      /** 分片上限和此次空闲总上限从同一个时刻计起。 */
      const now = performance.now()
      sliceEnd = now + Math.min(1, remaining)
      idleEnd = now + Math.min(3, remaining)
      queueWork()
    })
  }

  /**
   * 一次只创建或回收一个单元。可见内容补齐后，回收和预建继续使用后台优先级。
   */
  function queueWork() {
    if (queued || lifetime.signal.aborted || !isVirtual()) return
    queued = true
    post(() => {
      queued = false
      if (!isVirtual()) return
      /** 补建结束即可降低优先级，仍有回收工作时保持后台推进。 */
      const result = runOne()
      if (result !== 'built') urgent = false
      if (result !== 'settled') post(continueAfterCommit)
    })
  }

  /**
   * 框架微任务提交之后再检查预算。紧急工作最多占用下一帧 2ms，空闲工作按 1ms 续片。
   */
  function continueAfterCommit() {
    /** 此时前一格的框架提交已计入本片用时。 */
    const now = performance.now()
    if (now < sliceEnd) return queueWork()
    if (urgent) {
      if (!nextFrame) nextFrame = requestAnimationFrame(() => {
        nextFrame = 0
        sliceEnd = performance.now() + 2
        queueWork()
      })
    } else if (now < idleEnd - 0.3) {
      sliceEnd = Math.min(idleEnd, now + 1)
      queueWork()
    } else requestIdle()
  }

  return {
    requestIdle,
    /**
     * 首次越过预渲染边界时，从滚动采样时间 now 起留出 2ms 补建。后续通知不延长这次预算。
     */
    requestUrgent(now: number) {
      if (urgent) return
      urgent = true
      sliceEnd = now + 2
      queueWork()
    },
    /**
     * 取消空闲机会、下一帧与待发任务，旧窗口不再接收发布。
     */
    dispose() {
      lifetime.abort()
      cancelIdleCallback(idle)
      cancelAnimationFrame(nextFrame)
    },
  }
}
