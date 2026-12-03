/** 自动宿主仍受浏览器文档边界约束，不能在缺少文档时触发编译。 */
import { expect, test, vi } from 'vitest'
import { cssRoot } from './css-root'
import { rule } from './rule'
import { token } from './token'
import { JSDOM } from 'jsdom'

test('缺少浏览器文档时自动接入明确失败且不读取样式来源', () => {
  const read = vi.fn()
  const handle = rule('.NoDocumentProbe', 'color', token('red', { onFirstScan: read }))
  try {
    expect(() => cssRoot.mount({ createHost: true })).toThrow('缺少浏览器文档')
    expect(read).not.toHaveBeenCalled()
  } finally {
    handle.remove()
  }
})

test('底层宿主来自当前文档，不依赖全局 DOM 构造器', () => {
  const dom = new JSDOM('<!doctype html><style id="css-root">.existing { color: red }</style>')
  vi.stubGlobal('window', dom.window)
  vi.stubGlobal('document', dom.window.document)
  const handle = rule('.DocumentProbe', 'width', '62px')
  try {
    cssRoot.mount()
    const style = dom.window.document.querySelector<HTMLStyleElement>('style#css-root')!
    expect(style.textContent).toContain('.existing')
    expect(style.textContent).toContain('62px')
  } finally {
    handle.remove()
    vi.unstubAllGlobals()
    dom.window.close()
  }
})
