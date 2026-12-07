/** 使用真实指针检验阈值、捕获、位移和释放通知。 */
import { expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from '@/foundation'
import { Piv } from '../../../Piv/Piv'
import { dragGesture } from './dragGesture'

test('短按保留默认点击，越过阈值才建立节点拖动', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const starts: number[] = []
  const moves: number[] = []
  const ends: number[] = []
  let clicks = 0
  const dispose = render(() => (
    <Piv as="button" style={{ width: '140px', height: '32px' }}
      use={dragGesture({
        activationDistance: 8,
        onStart: event => starts.push(event.deltaX),
        onMove: event => moves.push(event.deltaX),
        onEnd: event => ends.push(event.deltaX),
      })}
      on={{ click: () => { clicks++ } }} />
  ), host)
  try {
    const button = host.querySelector('button')!
    await userEvent.click(button)
    expect(clicks).toBe(1)
    await userEvent.dragAndDrop(button, button, {
      sourcePosition: { x: 40, y: 12 },
      targetPosition: { x: 45, y: 12 },
    })
    expect(starts).toEqual([])
    await userEvent.dragAndDrop(button, button, {
      sourcePosition: { x: 40, y: 12 },
      targetPosition: { x: 65, y: 12 },
    })
    expect(starts).toHaveLength(1)
    expect(starts[0]).toBeCloseTo(25)
    expect(moves.at(-1)).toBeCloseTo(25)
    expect(ends).toHaveLength(1)
    expect(ends[0]).toBeCloseTo(25)
  } finally {
    dispose()
    host.remove()
  }
})
