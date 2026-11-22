/** 真实界面保留当前完成值，异步片段与后续显示各自保持对应结果。 */
import { afterEach, expect, test, vi } from 'vitest'
import { createState, Errored, flush, Loading, render, state, val, slice } from '@/foundation'
import { Piv } from '@/components/Piv/Piv'

let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
})

test('首次等待的片段固定旧请求，界面仍能显示后续新值', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const request = Promise.withResolvers<string>()
  const node = createState(request.promise)
  dispose = render(() => (
    <Errored fallback={<p>失败</p>}>
      <Loading fallback={<p>等待</p>}>
        <Piv as="span">{node}</Piv>
      </Loading>
    </Errored>
  ), host)
  expect(host.textContent).toBe('等待')
  const first = slice(node)
  node.set('当前值')
  flush()
  expect(host.textContent).toBe('当前值')
  request.resolve('旧请求完成值')
  expect(await first).toBe('旧请求完成值')
  expect(host.textContent).toBe('当前值')
  expect(await node).toBe('当前值')
})

test('已有显示遇到新请求时保持当前值，请求完成后更新界面', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const request = Promise.withResolvers<string>()
  const node = createState('初值')
  dispose = render(() => (
    <Errored fallback={<p>失败</p>}>
      <Loading fallback={<p>等待</p>}><Piv as="span">{node}</Piv></Loading>
    </Errored>
  ), host)
  expect(host.textContent).toBe('初值')
  node.set(request.promise)
  flush()
  expect(host.textContent).toBe('初值')
  expect(val(node)).toBe('初值')
  const current = slice(node)
  const settled = vi.fn()
  void current.then(settled, settled)
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(settled).not.toHaveBeenCalled()
  expect(host.textContent).toBe('初值')
  request.resolve('新值')
  expect(await current).toBe('新值')
  await expect.poll(() => host.textContent).toBe('新值')
  expect(await node).toBe('新值')
})

test('JSX 与手动读取共享已完成映射，不重复执行业务函数', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const source = createState(2)
  const mapper = vi.fn((value: number) => value * 2)
  const node = state(source, mapper)
  dispose = render(() => <Piv as="span">{node}</Piv>, host)
  expect(host.textContent).toBe('4')
  expect(mapper).toHaveBeenCalledTimes(1)
  const first = slice(node)
  source.set(3)
  flush()
  expect(host.textContent).toBe('6')
  expect(await first).toBe(4)
  expect(await node).toBe(6)
  expect(val(node)).toBe(6)
  expect(mapper).toHaveBeenCalledTimes(2)
})
