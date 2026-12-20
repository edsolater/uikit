/** 检查真实任务已有交付以后，滚动、退出数据及卸载对剩余步骤的作用。 */
import { expect, test, vi } from 'vitest'
import { createWorkScheduler, type TableItemWork } from './work-scheduler'

test('可见内容和回收无需等待空闲，预留等到空闲后交付', async () => {
  const idle = vi.spyOn(window, 'requestIdleCallback').mockReturnValue(0)
  const published: string[] = []
  const work = createWorkScheduler(() => [
    { key: '当前', kind: 'visible', publish() { published.push('当前') } },
    { key: '回收', publish() { published.push('回收') } },
    { key: '预留', kind: 'reserve', publish() { published.push('预留') } },
  ])
  try {
    work.invalidate()
    await expect.poll(() => idle.mock.calls.length).toBeGreaterThan(0)
    expect(published).toEqual(['当前', '回收'])
    idle.mock.calls[0][0]({ didTimeout: false, timeRemaining: () => 10 })
    await expect.poll(() => published.slice()).toEqual(['当前', '回收', '预留'])
  } finally {
    work.dispose()
    idle.mockRestore()
  }
})

test('旧执行让出期间退出的键重新出现，旧执行不能抢先发布新任务', async () => {
  const oldTurn = Promise.withResolvers<void>()
  const newTurn = Promise.withResolvers<void>()
  const turns = vi.spyOn(scheduler, 'yield').mockReturnValueOnce(oldTurn.promise).mockReturnValueOnce(newTurn.promise)
  const published: string[] = []
  let shown = true
  const work = createWorkScheduler(() => shown ? [
    { key: '同一行', kind: 'visible', publish() { published.push('内容') } },
  ] : [])
  try {
    work.invalidate()
    await expect.poll(() => turns.mock.calls.length).toBe(1)
    shown = false
    work.invalidate()
    await Promise.resolve()
    shown = true
    work.invalidate()
    await expect.poll(() => turns.mock.calls.length).toBe(2)
    oldTurn.resolve()
    await Promise.resolve()
    expect(published).toEqual([])
    newTurn.resolve()
    await expect.poll(() => published.slice()).toEqual(['内容'])
  } finally {
    work.dispose()
    turns.mockRestore()
    oldTurn.resolve()
    newTurn.resolve()
  }
})

test('已交付首个格的任务按最新需求续做，过期工作和卸载不能再提交', async () => {
  const published: string[] = []
  let rows = ['甲', '乙']
  const progress = new Map<string, number>()
  function* plan(): Generator<TableItemWork> {
    for (const key of rows) {
      if (progress.get(key) === 2) continue
      yield {
        key,
        kind: 'visible',
        publish() {
          const step = (progress.get(key) ?? 0) + 1
          published.push(key + step)
          progress.set(key, step)
          if (step === 1) {
            work.pause()
            return 'continue'
          }
        },
      }
    }
  }
  const work = createWorkScheduler(plan)
  try {
    work.invalidate()
    await expect.poll(() => published.slice()).toEqual(['甲1'])
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    expect(published).toEqual(['甲1'])
    rows = ['甲', '丙']
    work.resume()
    await expect.poll(() => published.slice()).toEqual(['甲1', '甲2', '丙1'])
    rows = ['丁']
    work.resume()
    await expect.poll(() => published.slice()).toEqual(['甲1', '甲2', '丙1', '丁1'])
    work.dispose()
    work.resume()
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    expect(published).toEqual(['甲1', '甲2', '丙1', '丁1'])
  } finally { work.dispose() }
})
