/**
 * 标题与说明的真实浏览器验证。
 *
 * 检查两种归属、动态内容和存在条件。
 *
 * 确保辅助说明不影响主标题定位和节点身份。
 */
import { expect, expectTypeOf, test } from 'vitest'
import { createState, flush, render } from '@/foundation'
import { cssRoot } from '@/style-system'
import { cssTokenName } from '@/style-system/token/css'
import type { PivProps } from '../../Piv/Piv'
import type { JSXable } from '../../tools/toJSX'
import { Heading } from './Heading'
import { headingSpaceAfter } from './Heading.style'
import type { HeadingProps } from './Heading.prop'
import { Title } from '../Title/Title'
import { titleSpaceAfter } from '../Title/Title.style'
import type { TitleProps } from '../Title/Title.prop'
import { Text } from '../Text/Text'
import { Block } from '../Block/Block'
import { Flow } from '../Flow/Flow'
import '@/css/uikit-root.css'

test('板块与正文标题各自拥有说明，更新不改变主标题身份', async () => {
  expectTypeOf<HeadingProps['description']>().toEqualTypeOf<PivProps['children']>()
  expectTypeOf<TitleProps['description']>().toEqualTypeOf<PivProps['children']>()
  /** 挂载内容。 */
  const host = document.body.appendChild(document.createElement('main'))
  /** 挂载 UIKit 样式。 */
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  /** 板块标题内容。 */
  const title = createState('板块标题')
  /** 板块标题的说明。 */
  const headingDescription = createState<JSXable>(undefined)
  /** 正文标题的说明。 */
  const titleDescription = createState<JSXable>('正文说明')
  /** 正文标题内容。 */
  const titleContentText = createState('正文标题')
  /** 当前渲染实例。 */
  const dispose = render(
    () => (
      <>
        <Heading level={2} description={headingDescription}>
          {title}
        </Heading>
        <Title description={titleDescription}>
          <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==" alt="图示" />
          <Text>{titleContentText}</Text>
        </Title>
        <p>正文与页脚不属于说明</p>
      </>
    ),
    host,
  )
  try {
    /** 板块标题真实节点。 */
    const heading = host.querySelector('h2')!
    /** 正文标题真实内容节点。 */
    const titleContent = host.querySelector('.Title-content')!
    expect(host.querySelectorAll('.Description')).toHaveLength(1)
    expect(heading.id).toBe('板块标题')
    expect(titleContent.querySelector('img')?.alt).toBe('图示')
    headingDescription.set('板块说明')
    titleDescription.set('新的正文说明')
    title.set('更新标题')
    titleContentText.set('更新正文标题')
    flush()
    await expect.poll(() => heading.id).toBe('更新标题')
    expect(host.querySelector('h2')).toBe(heading)
    expect(host.querySelector('.Title-content')).toBe(titleContent)
    expect(titleContent.textContent).toBe('更新正文标题')
    expect(heading.textContent).toBe('更新标题')
    expect(heading.parentElement!.querySelector('.Description')?.textContent).toBe('板块说明')
    expect(titleContent.parentElement!.querySelector('.Description')?.textContent).toBe('新的正文说明')
    expect(host.querySelector(':scope > p')!.closest('.Description')).toBeNull()
    headingDescription.set(0)
    flush()
    expect(heading.parentElement!.querySelector('.Description')?.textContent).toBe('0')
    headingDescription.set(9007199254740993n)
    titleDescription.set(Symbol('附加说明'))
    flush()
    expect(heading.nextElementSibling?.textContent).toBe('9007199254740993')
    expect(titleContent.nextElementSibling?.textContent).toBe('Symbol(附加说明)')
    expect(heading.id).toBe('更新标题')
    expect(host.querySelector('.Title-content')).toBe(titleContent)
    headingDescription.set(<strong>组合说明</strong>)
    flush()
    expect(heading.parentElement!.querySelector('.Description strong')?.textContent).toBe('组合说明')
    headingDescription.set(undefined)
    flush()
    expect(heading.parentElement!.querySelector('.Description')).toBeNull()
    expect(host.querySelectorAll('.Description')).toHaveLength(1)
    expect(host.querySelector('h2')).toBe(heading)
    headingDescription.set('')
    flush()
    expect(heading.parentElement!.querySelector('.Description')).toBeNull()
    expect(parseFloat(getComputedStyle(titleContent.parentElement!).fontSize)).toBeGreaterThan(
      parseFloat(getComputedStyle(titleContent.parentElement!.querySelector('.Description')!).fontSize),
    )
    const headingRegionStyle = getComputedStyle(heading.parentElement!)
    expect(headingRegionStyle.backgroundImage).toBe('none')
    expect(headingRegionStyle.borderBlockEndWidth).toBe('0px')
    expect(getComputedStyle(heading).paddingBlockEnd).toBe('0px')
    expect(host.querySelector('hr, .Divider')).toBeNull()
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})

test('存在条件作用于整个板块，恢复时复用标题与说明', () => {
  /** 独立挂载内容。 */
  const host = document.body.appendChild(document.createElement('main'))
  /** 挂载样式。 */
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  /** 首次尚未成立的存在条件。 */
  const visible = createState(false)
  /** 接收真正的标题节点。 */
  let headingRef: HTMLElement | undefined
  /** 当前渲染实例。 */
  const dispose = render(
    () => (
      <>
        <Heading level={2}>默认存在</Heading>
        <Heading level={2} if={undefined}>
          空条件隐藏
        </Heading>
        <Heading
          level={3}
          if={visible}
          description="附属说明"
          domRef={element => {
            headingRef = element
          }}
        >
          条件标题
        </Heading>
      </>
    ),
    host,
  )
  try {
    expect(host.querySelectorAll('.HeadingRegion')).toHaveLength(1)
    visible.set(true)
    flush()
    /** 首次显示的区域。 */
    const region = host.querySelectorAll<HTMLElement>('.HeadingRegion')[1]!
    /** 首次显示的标题。 */
    const heading = region.querySelector('h3')!
    /** 首次显示的说明。 */
    const description = region.querySelector('.Description')!
    expect(headingRef).toBe(heading)
    expect(heading.textContent).toBe('条件标题')
    visible.set(false)
    flush()
    expect(region.isConnected).toBe(false)
    expect(host.querySelector('.Description')).toBeNull()
    visible.set(true)
    flush()
    expect(host.querySelectorAll('.HeadingRegion')[1]).toBe(region)
    expect(region.querySelector('h3')).toBe(heading)
    expect(region.querySelector('.Description')).toBe(description)
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})

test('区域裁剪外边距时，标题与说明仍保有内部间距', () => {
  /** 挂载内容。 */
  const host = document.body.appendChild(document.createElement('main'))
  /** 挂载组件样式。 */
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  /** 动态说明来源。 */
  const description = createState<JSXable>(undefined)
  /** 当前组件渲染。 */
  const dispose = render(
    () => (
      <Block label="测试区域">
        <Heading level={2} description={description}>
          标题
        </Heading>
      </Block>
    ),
    host,
  )
  try {
    /** 外层具名区域。 */
    const block = host.querySelector<HTMLElement>('.Block')!
    /** 区域中的板块标题单元。 */
    const region = host.querySelector<HTMLElement>('.HeadingRegion')!
    /** 实际标题节点。 */
    const heading = region.querySelector('h2')!
    expect(Math.abs(region.getBoundingClientRect().top - block.getBoundingClientRect().top)).toBeLessThan(1)
    expect(Math.abs(region.getBoundingClientRect().bottom - block.getBoundingClientRect().bottom)).toBeLessThan(1)
    /** 没有说明时区域只包含标题，不产生空行。 */
    const initialHeight = region.getBoundingClientRect().height
    expect(region.children).toHaveLength(1)
    expect(getComputedStyle(region).getPropertyValue('margin-trim')).toBe('block')
    description.set(
      <>
        <p style={{ 'margin-block': '24px 6px' }}>补充说明</p>
        <p style={{ 'margin-block': '8px 32px' }}>复查结果</p>
      </>,
    )
    flush()
    /** 说明出现后的实际间距。 */
    const detail = region.querySelector<HTMLElement>('.Description')!
    /** 标题底部到说明顶部的距离。 */
    const gap = detail.getBoundingClientRect().top - heading.getBoundingClientRect().bottom
    expect(gap).toBeCloseTo(4, 1)
    expect(detail.getBoundingClientRect().bottom).toBeCloseTo(region.getBoundingClientRect().bottom, 1)
    expect(region.getBoundingClientRect().bottom).toBeCloseTo(block.getBoundingClientRect().bottom, 1)
    const [first, second] = [...detail.children].map(child => child.getBoundingClientRect())
    expect(first!.top).toBeCloseTo(detail.getBoundingClientRect().top, 1)
    expect(second!.top - first!.bottom).toBeCloseTo(8, 1)
    expect(second!.bottom).toBeCloseTo(detail.getBoundingClientRect().bottom, 1)
    expect(detail.getBoundingClientRect().left).toBeCloseTo(heading.getBoundingClientRect().left, 1)
    expect(detail.getBoundingClientRect().right).toBeCloseTo(heading.getBoundingClientRect().right, 1)
    expect(region.querySelector('h2')).toBe(heading)
    description.set(undefined)
    flush()
    expect(region.children).toHaveLength(1)
    expect(region.querySelector('h2')).toBe(heading)
    expect(Math.abs(region.getBoundingClientRect().height - initialHeight)).toBeLessThan(1)
    description.set('再次显示')
    flush()
    expect(
      Math.abs(
        region.querySelector<HTMLElement>('.Description')!.getBoundingClientRect().top -
          heading.getBoundingClientRect().bottom -
          gap,
      ),
    ).toBeLessThan(1)
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})

test('普通区域与顺序布局按各自边界保留组后留白', () => {
  /** 测试页面。 */
  const host = document.body.appendChild(document.createElement('main'))
  /** 样式挂载点。 */
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  /** 标题说明的动态来源。 */
  const description = createState<string | undefined>('说明')
  const root = document.documentElement
  const previousTheme = root.getAttribute('data-theme')
  root.removeAttribute('data-theme')
  /** 挂载普通区域和顺序布局。 */
  const dispose = render(
    () => (
      <>
        <Block label="普通区域">
          <Heading level={4} description={description} style={{ 'font-size': '40px' }}>
            标题
          </Heading>
          <p>普通正文</p>
        </Block>
        <Flow $col $gap="0">
          <Heading level={4} description="说明">
            标题
          </Heading>
          <p>顺序正文</p>
          <Title description="内容说明">正文标题</Title>
          <p>标题后的正文</p>
        </Flow>
      </>
    ),
    host,
  )
  try {
    /** 普通区域内的标题和正文。 */
    const block = host.querySelector<HTMLElement>('.Block')!
    const heading = block.querySelector<HTMLElement>('.Heading')!
    const detail = block.querySelector<HTMLElement>('.Description')!
    const body = block.querySelector<HTMLElement>('p')!
    const region = heading.parentElement!
    expect(detail.getBoundingClientRect().top - heading.getBoundingClientRect().bottom).toBeCloseTo(4, 1)
    expect(body.getBoundingClientRect().top - detail.getBoundingClientRect().bottom).toBeCloseTo(12, 1)
    expect(getComputedStyle(heading).fontSize).toBe('40px')
    expect(parseFloat(getComputedStyle(detail).fontSize)).toBeCloseTo(parseFloat(getComputedStyle(region).fontSize) * 0.75)
    const lightColor = getComputedStyle(detail).color
    root.setAttribute('data-theme', 'dark')
    expect(getComputedStyle(detail).color).not.toBe(lightColor)
    region.style.setProperty(cssTokenName(headingSpaceAfter), '20px')
    expect(body.getBoundingClientRect().top - detail.getBoundingClientRect().bottom).toBeCloseTo(20, 1)
    expect(detail.getBoundingClientRect().top - heading.getBoundingClientRect().bottom).toBeCloseTo(4, 1)
    description.set(undefined)
    flush()
    expect(body.getBoundingClientRect().top - heading.getBoundingClientRect().bottom).toBeCloseTo(20, 1)
    /** Flow 保留自己的布局边界与标题后留白。 */
    const flow = host.querySelector<HTMLElement>('.Flow')!
    const flowDetail = flow.querySelector<HTMLElement>('.HeadingRegion .Description')!
    const flowBody = flow.querySelector<HTMLElement>(':scope > p')!
    expect(flowBody.getBoundingClientRect().top - flowDetail.getBoundingClientRect().bottom).toBeCloseTo(12, 1)
    /** Title 没有额外组后留白，说明仍与主内容保持间距。 */
    const title = flow.querySelector<HTMLElement>('.Title')!
    const titleContent = title.querySelector<HTMLElement>('.Title-content')!
    const titleDetail = title.querySelector<HTMLElement>('.Description')!
    expect(getComputedStyle(title).getPropertyValue('margin-trim')).toBe('block')
    expect(titleDetail.getBoundingClientRect().top - titleContent.getBoundingClientRect().bottom).toBeCloseTo(4, 1)
    expect(
      title.nextElementSibling!.getBoundingClientRect().top - titleDetail.getBoundingClientRect().bottom,
    ).toBeCloseTo(0, 1)
    title.style.setProperty(cssTokenName(titleSpaceAfter), '10px')
    expect(title.nextElementSibling!.getBoundingClientRect().top - titleDetail.getBoundingClientRect().bottom)
      .toBeCloseTo(10, 1)
    expect(titleDetail.getBoundingClientRect().top - titleContent.getBoundingClientRect().bottom).toBeCloseTo(4, 1)
  } finally {
    if (previousTheme === null) root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', previousTheme)
    dispose()
    host.remove()
    style.remove()
  }
})
