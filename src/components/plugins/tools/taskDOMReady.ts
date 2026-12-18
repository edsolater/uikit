/**
 * 为 Task 提供已挂载的 DOM 节点。
 *
 * 负责等待、同步复核和取消接线，业务函数只接收可操作的节点。
 *
 * 挂载与执行可能分属不同阶段，最终复核可避免操作已释放的节点。
 */
import { AbortController, type TaskPlugin } from '@edsolater/fnkit'
import type { DomProxy } from './domProxy'

/**
 * 每次执行等待节点挂载，并在业务开始前提供 el。节点不可用时跳过业务操作，任务结果为 false。
 * 动态目标在 Task 启动时读取。调用方取消按原原因拒绝。
 * @example
 * const focus = task(({ el }) => {
 *   el.focus()
 *   return el.matches(':focus')
 * }, { plugin: [taskDOMReady(domProxy)] })
 * const focused = await focus().result // 聚焦成功时为 true
 * @param source - 元素代理或获取代理的函数
 * @returns 向任务提供 el 的插件
 */
export function taskDOMReady<El extends HTMLElement>(
  source: DomProxy<El> | (() => DomProxy<El> | undefined),
): TaskPlugin<{ el: El }, false> {
  const unavailable: { skip: false } = { skip: false }
  return {
    // 等待节点就绪，取消后停止后续操作
    async exec({ canContinue, onCancel }) {
      const dom = 'isReady' in source ? source : source()
      if (!dom) return unavailable

      const waiting = new AbortController()
      const subscription = onCancel(reason => waiting.abort(reason))
      try {
        if (!await dom.isReady(undefined, waiting.signal)) return unavailable
        const el = await dom
        await canContinue()
        return () => dom.isAttached(el) ? { members: { el } } : unavailable
      } finally {
        subscription.unsubscribe()
      }
    },
  }
}
