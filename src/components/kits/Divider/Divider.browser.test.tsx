/**
 * 验证真实内容分隔及其组件身份。
 *
 * 在同一篇正文中读取前后内容、原生分隔及定位标注。
 *
 * 卸载时检查本次分隔的结构登记退出。
 */
import { expect, test } from 'vitest'
import { page } from 'vitest/browser'
import { flush, render } from '@/foundation'
import { ComponentIdentityMarkerStructureViewTrigger } from '@/components'
import { componentBoundaries } from '@/components/tools/ComponentIdentityMarker/ComponentIdentityMarker'
import { cssRoot } from '@/style-system'
import { SceneTransitionExample } from './examples/scene-transition'
import '@/css/uikit-root.css'

test('原生分隔直接标记同一篇故事的场景转场', async () => {
  /** 浏览器的样式宿主。 */
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  /** 展示真实 Divider 示例并提供结构查看入口。 */
  const host = document.body.appendChild(document.createElement('main'))
  /** 卸载示例及其结构登记。 */
  const dispose = render(
    () => (
      <>
        <SceneTransitionExample />
        <ComponentIdentityMarkerStructureViewTrigger />
      </>
    ),
    host,
  )
  /** 当前 Divider 自己的结构定位边界。 */
  const boundary = [...componentBoundaries].find(
    entry => entry.componentName === 'Divider' && host.contains(entry.start),
  )

  try {
    /** 真实正文及其中唯一的原生分隔。 */
    const article = host.querySelector('article')!
    const divider = article.querySelector('hr.Divider')!
    expect(host.querySelectorAll('article')).toHaveLength(1)
    expect(article.parentElement?.classList.contains('Card')).toBe(true)
    expect([...article.children]).toEqual([divider])
    /** 结构定位的注释节点不参与正文顺序。 */
    const content = [...article.childNodes].filter(node =>
      node.nodeType === Node.ELEMENT_NODE ||
      (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()),
    )
    expect(content.map(node => node.nodeName)).toEqual(['#text', 'HR', '#text'])
    expect(content[0]?.textContent).toContain('渡轮靠岸')
    expect(content[2]?.textContent).toContain('档案员摊开一本受潮的日记')
    await expect.element(page.getByRole('separator')).toBeVisible()
    expect(divider.getBoundingClientRect().height).toBe(1)
    expect(getComputedStyle(divider).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')
    expect(boundary).toBeDefined()

    host.querySelector<HTMLButtonElement>('.ComponentIdentityMarkerStructureViewTrigger')!.click()
    flush()
    await expect.poll(() => document.querySelector('.StructureViewOverlay')?.textContent)
      .toContain('分割信息内容')
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
  expect([...componentBoundaries]).not.toContain(boundary)
})
