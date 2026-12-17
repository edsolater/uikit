/**
 * 字段持有稳定的公开 State。只读时跟随来源，首次写入普通值时才接入本地可写节点。
 * 切片和跨 State 读波需要固定工作范围，按需复用 StateCore 的队列。
 */
import { EventEmitter } from '@edsolater/fnkit'
import { createSignal, getOwner, onCleanup, runWithOwner, untrack } from 'solid-js'
import { connectStateBeforeWrite, isState, StateCore } from './core'
import { createStateProxy } from './state-proxy'
import { readTrackedStateResult } from './auto-track-runner'
import { val } from './tools/val'

/** 来源只在消费时取得；写入操作始终返回当前字段，不能泄漏共享目标。 */
export function createFieldState(source: () => unknown, afterWrite?: () => void) {
  const owner = getOwner()
  // 普通读取直接跟随来源。首次接管时通知已持有字段的读者。
  let local: StateCore | undefined
  const [changed, notify] = createSignal(false)
  const read = () => {
    // 在派生计算中复用同一读波的工作，写入后不必等 Solid 刷新才可读取。
    const tracked = readTrackedStateResult(field)
    if (tracked) return tracked.value
    changed()
    return val(local ?? source())
  }

  // 需要切片或派生属性时才建立队列，首次本地写入也复用它。
  let queue: StateCore | undefined
  const observe = () => queue ??= runWithOwner(owner, () => new StateCore({ sideEffect: source }))
  let events: EventEmitter<{ write: [read: () => unknown] }> | undefined

  // 原型保留 isState 身份。所有接触私有队列的方法均委托给真实节点。
  const field: StateCore = Object.assign(Object.create(StateCore.prototype), {
    _read: read,
    collapse: read,
    _slice: () => observe()._slice(),
    then: (...args: Parameters<StateCore['then']>) => observe().then(...args),
    _getReadProduct: () => observe()._getReadProduct(),
    _getCompletionReader: () => observe()._getCompletionReader(),
    _onTodoStepsChanged: (notify: () => void) => observe()._onTodoStepsChanged(notify),
    subscribe: (notify: (read: () => unknown) => void) => {
      if (!events) {
        events = new EventEmitter()
        if (owner) runWithOwner(owner, () => onCleanup(() => events?.removeAllListeners()))
      }
      return events.on('write', notify)
    },
    set: (dispatch: unknown) => {
      const input = untrack(source)
      let target: StateCore
      if (isState(input)) target = input
      else if (local) target = local
      else {
        target = observe()
        connectStateBeforeWrite(target)
        local = target
        notify(true)
      }
      // 只转发本次指令实际成立的通知。同值跳过与相等判断由原节点负责。
      let written = false
      if (!events) target.set(dispatch)
      else {
        const subscription = target.subscribe(() => { written = true })
        try { target.set(dispatch) }
        finally { subscription.unsubscribe() }
      }
      afterWrite?.()
      // 解除转接后再通知，订阅者写入下一项时不会重复经过本次转接。
      if (written) events?.emit('write', [read])
      return proxy
    },
  })
  const proxy = createStateProxy(field)
  return proxy
}
