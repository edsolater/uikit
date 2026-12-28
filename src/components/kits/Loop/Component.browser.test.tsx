/** 验证公开 Loop 的内容工厂、实例登记和卸载。 */
import { expect, test } from 'vitest'
import { createState, flush, render } from '@/foundation'
import { getControllers } from '../../tools/kit'
import { Loop } from './Component'
import type { LoopController } from './props'

test('替换列表内容工厂后已挂载条目和新增条目都使用最新函数', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const items = createState(['甲'])
  const factory = createState(() => (item: string) => '旧' + item)
  const dispose = render(() => <Loop each={items}>{factory}</Loop>, host)
  try {
    await expect.poll(() => host.textContent).toBe('旧甲')
    factory.set(() => item => '新' + item)
    flush()
    await expect.poll(() => host.textContent).toBe('新甲')
    items.set(['甲', '乙'])
    flush()
    await expect.poll(() => host.textContent).toBe('新甲新乙')
  } finally {
    dispose()
    host.remove()
  }
})

test('条目工厂收到数据和索引，只有提供引用的 Loop 登记实例', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const instances = getControllers(Loop)
  let current!: LoopController<number>
  const dispose = render(() => (
    <>
      <Loop each={['甲']}>{(item, index) => item + index()}</Loop>
      <Loop each={[2]} ref={controller => { current = controller }}>{item => item + 1}</Loop>
    </>
  ), host)
  try {
    await expect.poll(() => host.textContent).toBe('甲03')
    expect(instances).toHaveLength(1)
    expect(instances[0]).toBe(current)
  } finally {
    dispose()
    host.remove()
  }
  expect(instances).toHaveLength(0)
})
