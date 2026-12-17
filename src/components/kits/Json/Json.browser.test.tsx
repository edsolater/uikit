/** 验证 Json 独立于 Database 使用时的内容和布局。 */
import { expect, test } from 'vitest'
import { createState, flush, render, val } from '@/foundation'
import { cssRoot } from '@/style-system'
import { Json } from '../../index'

test('独立展示可更新的 JSON，视觉折行不修改原值', () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const host = document.body.appendChild(document.createElement('div'))
  host.style.width = '120px'
  const data = createState<unknown>({ identity: 'abcdef'.repeat(50), H: 0.123456789 })
  const dispose = render(() => <Json data={data} />, host)
  try {
    const json = host.querySelector('.Json')!
    expect(json.textContent).toBe(JSON.stringify(val(data), null, 2))
    expect(host.scrollWidth).toBe(host.clientWidth)
    for (const value of [[false, null], '原文', 0, null]) {
      data.set(value)
      flush()
      expect(json.textContent).toBe(JSON.stringify(value, null, 2))
    }
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})
