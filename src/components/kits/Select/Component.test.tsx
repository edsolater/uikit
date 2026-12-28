// @vitest-environment jsdom
/** 选项身份由value决定，刷新文字不替换DOM，也不丢失重复值的原生选项。 */
import { expect, test } from 'vitest'
import { createState, flush, render } from '@/foundation'
import { Select } from './Component'

test('同值文字刷新保留选项，原生选择仍返回value，重复value保留每一项', () => {
  const options = createState([{ value: 'a', label: '甲' }, { value: 'b', label: '乙' }])
  const choice = createState('a')
  const host = document.createElement('main')
  const dispose = render(() => <Select value={choice} options={options} onChange={choice.set} />, host)
  try {
    const original = host.querySelectorAll('option')
    options.set([{ value: 'a', label: '新甲' }, { value: 'b', label: '新乙' }])
    flush()
    expect(host.querySelectorAll('option')[0]).toBe(original[0])
    expect(host.querySelectorAll('option')[1]).toBe(original[1])
    expect(host.textContent).toBe('新甲新乙')
    const field = host.querySelector('select')!
    field.value = 'b'
    field.dispatchEvent(new Event('change', { bubbles: true }))
    flush()
    expect(field.value).toBe('b')
    options.set([{ value: 'a', label: '重复一' }, { value: 'a', label: '重复二' }])
    flush()
    expect(host.querySelectorAll('option')).toHaveLength(2)
    expect(host.textContent).toBe('重复一重复二')
  } finally { dispose() }
})
