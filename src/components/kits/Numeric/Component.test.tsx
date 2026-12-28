// @vitest-environment jsdom
/** 原始值与有效位props共同决定可见数字，缺值保留斜杠。 */
import { expect, test } from 'vitest'
import { render } from '@solidjs/web'
import { flush } from 'solid-js'
import { createState } from '@/foundation'
import { Numeric } from './Component'

test('固定有效位并响应位数及原值变化', () => {
  const value = createState<number | undefined>(14),
    digits = createState<number | undefined>(3),
    percent = createState(false)
  const host = document.createElement('div')
  const dispose = render(
    () => <Numeric value={value} significantDigits={digits} percent={percent} htmlProps={{ title: '数值' }} />,
    host,
  )
  try {
    expect(host.textContent).toBe('14.0')
    expect(host.firstElementChild?.tagName).toBe('SPAN')
    expect(host.firstElementChild?.getAttribute('title')).toBe('数值')
    digits.set(4)
    flush()
    expect(host.textContent).toBe('14.00')
    value.set(0.0123456)
    flush()
    expect(host.textContent).toBe('0.01235')
    digits.set(undefined)
    flush()
    expect(host.textContent).toBe('0.0123')
    percent.set(true)
    flush()
    expect(host.textContent).toBe('1.23%')
    value.set(undefined)
    flush()
    expect(host.textContent).toBe('/')
    expect(host.firstElementChild?.tagName).toBe('SPAN')
  } finally {
    dispose()
  }
})
