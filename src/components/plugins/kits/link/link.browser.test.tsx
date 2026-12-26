/** 验证链接节点、大纲和异步激活使用真实浏览器行为。 */
import { expect, test, vi } from 'vitest'
import { cssRoot } from '@/style-system'
import { userEvent } from 'vitest/browser'
import { Card, Content, Heading, Link, Piv, clickable, link } from '@/components'
import { configPlugin } from '../../tools/configPlugin'
import { createState, render, val } from '@/foundation'

test('Heading 链接使用外层原生锚点，保留自动标题和一次原生键盘激活', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const originalHash = location.hash
  let clicks = 0
  let element: HTMLElement | undefined
  const dispose = render(() => (
    <Content>
      <Content>
        <Heading
          use={link({ href: '#link-heading-target' })}
          domRef={node => { element = node }}
          description="说明"
        >
          项目标题
        </Heading>
      </Content>
    </Content>
  ), host)

  try {
    const anchor = host.querySelector('a.Link')!
    expect(element).toBe(anchor.querySelector('h2'))
    expect(anchor.querySelector('.Description')?.textContent).toBe('说明')
    anchor.addEventListener('click', () => { clicks++ })
    expect(anchor.querySelector('h2')?.textContent).toBe('项目标题')
    expect(anchor.getAttribute('href')).toBe('#link-heading-target')
    expect(host.querySelectorAll('a')).toHaveLength(1)
    await userEvent.click(element!)
    expect(clicks).toBe(1)
    await userEvent.keyboard('{Enter}')
    expect(clicks).toBe(2)
    expect(location.hash).toBe('#link-heading-target')
  } finally {
    history.replaceState(null, '', location.pathname + location.search + originalHash)
    dispose()
    host.remove()
  }
})

test('插件和 Link 随来源设置和清除原生目标及安全关系', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  /** 同一份导航偏好分别由插件和 Kit 消费。 */
  const openInNewTab = createState<boolean | undefined>(undefined)
  const dispose = render(() => {
    /** 由同一实例接管目标与安全关系，不靠重新配置插件。 */
    const { plugin: link_ } = configPlugin(link, { href: '#project', openInNewTab })
    return (
      <>
        <Heading use={link_}>
          项目名称
        </Heading>
        <Link href="#project" openInNewTab={openInNewTab}>项目</Link>
      </>
    )
  }, host)

  try {
    const [headingAnchor, linkAnchor] = host.querySelectorAll('a')
    expect([headingAnchor!.target, headingAnchor!.rel]).toEqual(['', ''])
    expect([linkAnchor!.target, linkAnchor!.rel]).toEqual(['', ''])
    openInNewTab.set(true)
    for (const anchor of [headingAnchor!, linkAnchor!]) {
      await expect.poll(() => anchor.target).toBe('_blank')
      await expect.poll(() => anchor.rel).toBe('noopener noreferrer')
    }
    openInNewTab.set(undefined)
    await expect.poll(() => [headingAnchor!.target, headingAnchor!.rel]).toEqual(['', ''])
    await expect.poll(() => [linkAnchor!.target, linkAnchor!.rel]).toEqual(['', ''])
    expect([...host.querySelectorAll('a')]).toEqual([headingAnchor, linkAnchor])
  } finally {
    dispose()
    host.remove()
  }
})

test('被覆盖的异步导航偏好不阻塞链接，撤销覆盖后恢复偏好', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const preference = Promise.withResolvers<boolean>()
  const override = createState(true)
  const dispose = render(() => {
    return (
      <Link
        href="#project"
        openInNewTab={preference.promise}
        htmlProps={val(override) ? { target: '_self', rel: 'author' } : {}}
      >
        项目
      </Link>
    )
  }, host)
  try {
    const anchor = host.querySelector('a')!
    await expect.poll(() => anchor.getAttribute('href')).toBe('#project')
    await expect.poll(() => [anchor.target, anchor.rel]).toEqual(['_self', 'author'])
    preference.resolve(true)
    await preference.promise
    override.set(false)
    await expect.poll(() => [anchor.target, anchor.rel]).toEqual(['_blank', 'noopener noreferrer'])
    expect(host.querySelector('a')).toBe(anchor)
  } finally {
    dispose()
    host.remove()
  }
})

test('Link 默认防重入，普通 Clickable 可选择开启，失败后都能再次执行', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const linkTarget = vi.fn<() => Promise<string | undefined>>()
  const guarded = vi.fn<() => Promise<void>>()
  const unguarded = vi.fn<() => Promise<void>>()
  const url = Promise.withResolvers<string | undefined>()
  const action = Promise.withResolvers<void>()
  const failure = new Error('异步动作失败')
  const report = vi.spyOn(globalThis, 'reportError').mockImplementation(() => {})
  linkTarget.mockReturnValueOnce(url.promise).mockResolvedValue(undefined)
  guarded.mockReturnValueOnce(action.promise).mockResolvedValue(undefined)
  unguarded.mockReturnValue(action.promise.catch(() => {}))

  const dispose = render(() => (
    <>
      <Heading use={link({ resolveHref: linkTarget })}>异步链接</Heading>
      <Piv class="Guarded" use={clickable({ preventReentry: true, onClick: guarded })} />
      <Piv class="Unguarded" use={clickable({ onClick: unguarded })} />
    </>
  ), host)
  try {
    const anchor = host.querySelector<HTMLElement>('a[role="link"]')!
    anchor.click()
    anchor.click()
    expect(linkTarget).toHaveBeenCalledTimes(1)
    expect(anchor.isConnected).toBe(true)
    for (const selector of ['.Guarded', '.Unguarded']) {
      const node = host.querySelector<HTMLElement>(selector)!
      node.click()
      node.click()
    }
    expect(guarded).toHaveBeenCalledTimes(1)
    expect(unguarded).toHaveBeenCalledTimes(2)

    url.reject(failure)
    action.reject(failure)
    await expect.poll(() => report.mock.calls.length).toBe(2)
    anchor.click()
    host.querySelector<HTMLElement>('.Guarded')!.click()
    expect(linkTarget).toHaveBeenCalledTimes(2)
    expect(guarded).toHaveBeenCalledTimes(2)
  } finally {
    report.mockRestore()
    dispose()
    host.remove()
  }
})

test('等待访问地址期间卸载，随后解析的地址不会触发导航', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const destination = Promise.withResolvers<string | undefined>()
  const originalURL = location.href
  const resolveHref = vi.fn(() => destination.promise)
  const dispose = render(() => <Heading use={link({ resolveHref })}>待打开</Heading>, host)

  try {
    host.querySelector('a')!.click()
    expect(resolveHref).toHaveBeenCalledOnce()
    dispose()
    destination.resolve('#link-after-dispose')
    await destination.promise
    await Promise.resolve()
    expect(location.href).toBe(originalURL)
  } finally {
    if (location.href !== originalURL) history.replaceState(null, '', originalURL)
    host.remove()
  }
})

test('整卡链接保留卡片宿主，随卡片一起隐藏和恢复', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const visible = createState(true)
  const dispose = render(() => <Card if={visible} use={link({ href: '#card' })}>项目</Card>, host)
  try {
    const card = host.querySelector('a.Link > div.Card')!
    expect(card.textContent).toBe('项目')
    visible.set(false)
    await expect.poll(() => host.querySelector('a')).toBeNull()
    visible.set(true)
    await expect.poll(() => host.querySelector('a.Link > div.Card')).toBe(card)
  } finally {
    dispose()
    host.remove()
  }
})

test('链接样式覆盖每个直属元素并保留孙级自己的颜色和光标', () => {
  const styles = document.head.appendChild(document.createElement('style'))
  styles.id = 'css-root'
  cssRoot.mount()
  const host = document.body.appendChild(document.createElement('div'))
  const dispose = render(() => (
    <Link href="#items">
      <span><span>内部</span></span>
      <span>第二项</span>
    </Link>
  ), host)
  try {
    const anchor = host.querySelector('a')!
    const nested = anchor.querySelector('span span')!
    const local = document.head.appendChild(document.createElement('style'))
    local.textContent = 'span { color: rgb(7, 8, 9); cursor: text }'
    try {
      expect(anchor.children.length).toBe(2)
      for (const item of anchor.children) {
        expect(getComputedStyle(item).color).toBe(getComputedStyle(anchor).color)
        expect(getComputedStyle(item).cursor).toBe('pointer')
      }
      expect(getComputedStyle(nested).color).toBe('rgb(7, 8, 9)')
      expect(getComputedStyle(nested).cursor).toBe('text')
    } finally {
      local.remove()
    }
  } finally {
    dispose()
    host.remove()
    styles.remove()
  }
})
