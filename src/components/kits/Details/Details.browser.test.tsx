/**
 * 折叠阅读区域的原生交互验证。
 *
 * 核对摘要键盘操作能真正展开内容。
 *
 * 防止重命名和组合变化丢失阅读入口。
 */
import { expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createState, Loading, render } from '@/foundation'
import { Details } from './Details'

test('异步摘要显示后保留原生键盘展开行为', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  /** 调用方单独加载的摘要文字。 */
  const summary = Promise.withResolvers<string>()
  const dispose = render(
    () => (
      <>
        <Details summary="默认展开">内容可见</Details>
        <Loading fallback="等待摘要">
          <Details summary={summary.promise} open={false}>
            实际内容
          </Details>
        </Loading>
      </>
    ),
    host,
  )
  try {
    expect(host.querySelector('details')?.open).toBe(true)
    expect(host.textContent).toContain('等待摘要')
    summary.resolve('详情')
    await expect.poll(() => host.querySelectorAll('summary')[1]?.textContent).toBe('详情')
    const closedDetails = host.querySelectorAll('details')[1]!
    expect(closedDetails.open).toBe(false)
    closedDetails.querySelector('summary')!.focus()
    await userEvent.keyboard('{Enter}')
    await expect.poll(() => closedDetails.open).toBe(true)
  } finally {
    dispose()
    host.remove()
  }
})

test('展开来源更新并在缺值时恢复默认展开', async () => {
  const open = createState<boolean | undefined>(false)
  const host = document.body.appendChild(document.createElement('div'))
  const dispose = render(() => <Details summary="详情" open={open}>内容</Details>, host)
  try {
    const details = host.querySelector('details')!
    expect(details.open).toBe(false)
    open.set(true)
    await expect.poll(() => details.open).toBe(true)
    open.set(false)
    await expect.poll(() => details.open).toBe(false)
    open.set(undefined)
    await expect.poll(() => details.open).toBe(true)
  } finally {
    dispose()
    host.remove()
  }
})
