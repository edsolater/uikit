/** 用真实样式和身份边界观察状态灯的更新。 */
import { expect, test } from 'vitest'
import { UIKitRoot, StatusLight, Text, type StatusLightAppearance } from '@/components'
import { componentBoundaries } from '@/components/tools/ComponentIdentityMarker/ComponentIdentityMarker'
import { createState, flush, render } from '@/foundation'

test('渲染单个行内状态点并随状态与颜色映射更新', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const status = createState<string | boolean>(false)
  const colors = createState<Record<string, StatusLightAppearance>>({ boot: '#b36b18' })
  const dispose = render(
    () => (
      <UIKitRoot>
        <StatusLight status={status} statusColor={colors} />
        <Text inline>服务状态</Text>
      </UIKitRoot>
    ),
    host,
  )
  const boundary = [...componentBoundaries].find(
    entry => entry.componentName === 'StatusLight' && host.contains(entry.start),
  )

  try {
    const light = host.querySelector<HTMLSpanElement>('span.StatusLight')!
    expect(host.querySelectorAll('.StatusLight')).toHaveLength(1)
    expect(light.textContent).toBe('')
    expect(light.getAttribute('aria-hidden')).toBe('true')
    expect(light.tabIndex).toBe(-1)
    expect(boundary).toBeDefined()

    const lightStyle = getComputedStyle(light)
    const offColor = lightStyle.backgroundColor
    expect(lightStyle.display).toBe('inline-block')
    expect(lightStyle.boxShadow).toBe('none')
    const pixel = document.createElement('canvas').getContext('2d')!
    pixel.fillStyle = offColor
    pixel.fillRect(0, 0, 1, 1)
    const [red, green, blue] = pixel.getImageData(0, 0, 1, 1).data
    expect(Math.min(red!, green!, blue!)).toBeGreaterThan(153)

    status.set(true)
    flush()
    expect(lightStyle.backgroundColor).not.toBe(offColor)
    expect(lightStyle.boxShadow).not.toBe('none')

    status.set('true')
    flush()
    expect(lightStyle.backgroundColor).toBe(offColor)
    expect(lightStyle.boxShadow).toBe('none')

    status.set('toString')
    flush()
    expect(lightStyle.backgroundColor).toBe(offColor)

    status.set('boot')
    flush()
    expect(lightStyle.backgroundColor).toBe('rgb(179, 107, 24)')
    expect(lightStyle.boxShadow).toBe('none')

    colors.set({ boot: { color: '#228866', glow: true } })
    flush()
    expect(lightStyle.backgroundColor).toBe('rgb(34, 136, 102)')
    expect(lightStyle.boxShadow).not.toBe('none')
    expect(host.querySelector('.StatusLight')).toBe(light)
  } finally {
    dispose()
    host.remove()
  }
  expect([...componentBoundaries]).not.toContain(boundary)
})
