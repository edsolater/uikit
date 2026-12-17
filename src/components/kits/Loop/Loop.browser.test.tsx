/** 验证公开 Loop 的内容工厂、实例登记和卸载。 */
import { expect, test } from 'vitest'
import { render } from '@/foundation'
import { getControllers } from '../../tools/kit'
import { Loop } from './Loop'
import type { LoopController } from './Loop.prop'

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
