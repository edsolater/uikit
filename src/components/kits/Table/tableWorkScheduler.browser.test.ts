/** 检查真实任务已有交付以后，滚动、退出数据及卸载对剩余步骤的作用。 */
import { expect, test } from 'vitest'
import { createTableWorkScheduler, type TableItemWork } from './tableWorkScheduler'

test('已交付首个格的任务按最新需求续做，过期工作和卸载不能再提交', async () => {
  const published: string[] = []
  let rows = ['甲', '乙']
  const progress = new Map<string, number>()
  function* plan(): Generator<TableItemWork> {
    for (const key of rows) {
      if (progress.get(key) === 2) continue
      yield {
        key,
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
  const work = createTableWorkScheduler(plan)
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
