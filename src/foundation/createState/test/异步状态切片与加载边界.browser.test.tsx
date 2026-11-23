/** 真实界面保留当前完成值，异步片段与后续显示各自保持对应结果。 */
import { isPending } from 'solid-js'
import { afterEach, expect, test, vi } from 'vitest'
import {
  createState,
  Errored,
  flush,
  Loading,
  render,
  state,
  val,
  slice,
} from '@/foundation'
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
  dispose = render(
    () => (
      <Errored fallback={<p>失败</p>}>
        <Loading fallback={<p>等待</p>}>
          <Piv as="span">{node}</Piv>
        </Loading>
      </Errored>
    ),
    host,
  )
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
  dispose = render(
    () => (
      <Errored fallback={<p>失败</p>}>
        <Loading fallback={<p>等待</p>}>
          <Piv as="span">{node}</Piv>
        </Loading>
      </Errored>
    ),
    host,
  )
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

test('等待状态随请求变化，即使界面始终显示同一个值', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const node = createState(1)
  const request = Promise.withResolvers<number>()
  dispose = render(() => (
    <section>{isPending(node.accessor) ? '等待' : '就绪'}：{val(node)}</section>
  ), host)
  expect(host.textContent).toBe('就绪：1')
  node.set(request.promise)
  flush()
  expect(host.textContent).toBe('等待：1')
  request.resolve(1)
  await slice(node)
  await expect.poll(() => host.textContent).toBe('就绪：1')
})

test('新值结束界面的等待，旧切片仍能收到原请求结果', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const node = createState(1)
  const request = Promise.withResolvers<number>()
  dispose = render(() => (
    <section>{isPending(node.accessor) ? '等待' : '就绪'}：{val(node)}</section>
  ), host)
  node.set(request.promise)
  flush()
  expect(host.textContent).toBe('等待：1')
  const previous = slice(node)
  node.set(7)
  flush()
  await expect.poll(() => host.textContent).toBe('就绪：7')
  request.resolve(3)
  expect(await previous).toBe(3)
  expect(host.textContent).toBe('就绪：7')
})

test('JSX 与手动读取共享已完成映射，不重复执行业务函数', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const count = createState(2)
  const mapper = vi.fn((value: number) => value * 2)
  const node = state(count, mapper)
  dispose = render(() => <Piv as="span">{node}</Piv>, host)
  expect(host.textContent).toBe('4')
  expect(mapper).toHaveBeenCalledTimes(1)
  const first = slice(node)
  count.set(3)
  flush()
  expect(host.textContent).toBe('6')
  expect(await first).toBe(4)
  expect(await node).toBe(6)
  expect(val(node)).toBe(6)
  expect(mapper).toHaveBeenCalledTimes(2)
})

test('同步前缀展示2时保留原生pending，完整请求与界面随后得到11', async () => {
  const request = Promise.withResolvers<number>()
  const node = createState(1)
  const prefix = vi.fn((value: number) => value + 1)
  const tail = vi.fn((value: number) => value + 1)
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(
    () => (
      <Loading fallback={<p>等待</p>}>
        <Piv as="span">{node}</Piv>
      </Loading>
    ),
    host,
  )
  expect(host.textContent).toBe('1')
  node
    .set(prefix)
    .set(() => request.promise)
    .set(tail)
  flush()
  expect(host.textContent).toBe('2')
  expect(isPending(node.accessor)).toBe(true)
  const complete = slice(node)
  request.resolve(10)
  expect(await complete).toBe(11)
  await expect.poll(() => host.textContent).toBe('11')
  expect(isPending(node.accessor)).toBe(false)
  expect(prefix).toHaveBeenCalledTimes(1)
  expect(tail).toHaveBeenCalledTimes(1)
})

test('首次等待交给Loading，真正完成undefined后正常交付', async () => {
  const request = Promise.withResolvers<undefined>()
  const node = createState(request.promise)
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(
    () => (
      <Loading fallback={<p>等待</p>}>
        <span>{String(val(node))}</span>
      </Loading>
    ),
    host,
  )
  expect(host.textContent).toBe('等待')
  request.resolve(undefined)
  expect(await slice(node)).toBeUndefined()
  await expect.poll(() => host.textContent).toBe('undefined')
})
