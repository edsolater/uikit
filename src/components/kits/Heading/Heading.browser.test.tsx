/**
 * Heading的真实浏览器行为验收。
 *
 * 验证标题层级、内容定位身份及隐藏期间的最新文字恢复。
 *
 * 通过正式FAB确认标题不依赖Text或另一份查看状态。
 */
import { render } from '@solidjs/web'
import { flush } from 'solid-js'
import { afterEach, beforeEach, describe, expect, expectTypeOf, test } from 'vitest'
import { cssRoot } from '@/style-system'
import { createState, For, Show, val } from '@/foundation'
import {
  Content,
  Flex,
  Grid,
  Main,
  Panel,
  UIKitRoot,
  Section,
  Heading,
  ComponentIdentityMarkerStructureViewTrigger,
  type HeadingProps,
  type HeadingController,
  Title,
  type TitleProps,
  type TitleController,
} from '@/components'
import { componentBoundaries } from '../../tools/kit'
import { HeadingLevelsExample } from './examples/heading-levels'
import '@/css/uikit-root.css'

let dispose: (() => void) | undefined
let styleHost: HTMLStyleElement

beforeEach(() => {
  styleHost = document.head.appendChild(document.createElement('style'))
  styleHost.id = 'css-root'
  cssRoot.mount()
})

afterEach(() => {
  dispose?.()
  dispose = undefined
  styleHost.remove()
  document.body.replaceChildren()
})

describe('Heading', () => {
  test('组合与动态文字决定id，保留两类ref并在退出后停止同步', async () => {
    const explicitId = createState<string | undefined>(),
      visible = createState(true),
      hasContent = createState(true),
      content = createState('内容')
    let element!: HTMLElement, controller: HeadingController | undefined
    let domReceives = 0,
      controllerReceives = 0,
      domCleanups = 0,
      controllerCleanups = 0
    const host = document.body.appendChild(document.createElement('main'))
    dispose = render(
      () => (
        <Show when={val(visible)}>
          <Heading
            shadowProps={{ id: explicitId }}
            ref={value => {
              controller = value
              controllerReceives++
              return () => {
                controllerCleanups++
              }
            }}
            domRef={value => {
              element = value
              domReceives++
              return () => {
                domCleanups++
              }
            }}
          >
            <Show when={val(hasContent)}>
              <strong>组合 </strong>
              <span>{val(content)}</span>
            </Show>
          </Heading>
        </Show>
      ),
      host,
    )
    await expect.poll(() => element.id).toBe('组合 内容')
    expect(controller).toBeDefined()
    expect(controller).not.toBe(element)
    expect(controllerReceives).toBe(1)
    expect(domReceives).toBe(1)
    const hash = location.hash
    element.click()
    expect(location.hash).toBe(hash)
    expect(element.closest('a')).toBeNull()
    explicitId.set('fixed')
    content.set('中文 / #空格')
    flush()
    await expect.poll(() => element.id).toBe('fixed')
    explicitId.set(undefined)
    await expect.poll(() => element.id).toBe('组合 中文 / #空格')
    element.querySelector('span')!.firstChild!.textContent = '子节点更新'
    await expect.poll(() => element.id).toBe('组合 子节点更新')
    hasContent.set(false)
    flush()
    await expect.poll(() => element.id).toBe('')
    visible.set(false)
    flush()
    expect(domCleanups).toBe(1)
    expect(controllerCleanups).toBe(1)
    element.textContent = '退出后的文字'
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(element.id).toBe('')
  })

  test('四级标题单元有递减的上下留白，原生标题仍接收样式', () => {
    const levels: HeadingProps['level'][] = [1, 2, 3, 4]
    const host = document.body.appendChild(document.createElement('main'))
    dispose = render(
      () => (
        <>
          <For each={levels}>
            {level => (
              <Content as="section">
                <p>标题前内容</p>
                <Heading level={level}>分级标题</Heading>
                <p>标题后内容</p>
              </Content>
            )}
          </For>
          <Heading level={2} style={{ 'margin-block-start': '7px', 'margin-block-end': '9px' }}>
            调用方留白
          </Heading>
        </>
      ),
      host,
    )

    const headings = [...host.querySelectorAll<HTMLElement>('section .HeadingRegion')]
    let previousStart = Infinity,
      previousEnd = Infinity
    for (const heading of headings) {
      const computed = getComputedStyle(heading)
      const start = parseFloat(computed.marginBlockStart),
        end = parseFloat(computed.marginBlockEnd)
      expect(start).toBeGreaterThan(0)
      expect(end).toBeGreaterThan(0)
      expect(start).toBeLessThan(previousStart)
      expect(end).toBeLessThan(previousEnd)
      const rect = heading.getBoundingClientRect()
      expect(rect.top - heading.previousElementSibling!.getBoundingClientRect().bottom).toBeGreaterThan(0)
      expect(heading.nextElementSibling!.getBoundingClientRect().top - rect.bottom).toBeGreaterThan(0)
      previousStart = start
      previousEnd = end
    }
    const overridden = host.querySelector<HTMLElement>(':scope > .HeadingRegion > .Heading')!
    expect(overridden.style.marginBlockStart).toBe('7px')
    expect(overridden.style.marginBlockEnd).toBe('9px')
    expect(getComputedStyle(overridden.parentElement!).marginBlockStart).toBe(getComputedStyle(headings[1]!).marginBlockStart)
    expect(getComputedStyle(overridden.parentElement!).marginBlockEnd).toBe(getComputedStyle(headings[1]!).marginBlockEnd)
  })

  test('示例的四级原生标题各归属一个具名内容块', () => {
    const host = document.body.appendChild(document.createElement('main'))
    dispose = render(() => <HeadingLevelsExample />, host)
    const sections = [...host.querySelectorAll('section.Section.Content')]
    const headings = [...host.querySelectorAll<HTMLHeadingElement>('h1, h2, h3, h4')]
    expect(sections).toHaveLength(4)
    expect(headings.map(heading => heading.tagName)).toEqual(['H1', 'H2', 'H3', 'H4'])
    expect(headings.map(heading => heading.closest('section.Section'))).toEqual(sections)
    expect(sections.map(section => section.getAttribute('aria-label'))).toEqual(headings.map(heading => heading.textContent))
    expect(sections.slice(1).every((section, index) => sections[index]!.contains(section))).toBe(true)
    const boundaries = [...componentBoundaries].filter(boundary => host.contains(boundary.start))
    expect(boundaries.filter(boundary => boundary.componentName === 'Heading')).toHaveLength(4)
    expect(boundaries.filter(boundary =>
      boundary.componentName === 'Section' && boundary.start.nextElementSibling?.matches('section.Section'),
    ).map(boundary => boundary.readLabel()))
      .toEqual(headings.map(heading => heading.textContent))
    expect(host.querySelector('hr, .Divider')).toBeNull()
  })

  test('标题沿用最近的 Content 层级，Panel 不增加层级，Main 和 UIKitRoot 各自重新开始', async () => {
    const host = document.body.appendChild(document.createElement('div'))
    dispose = render(() => (
      <>
        <Heading>独立标题</Heading>
        <Content>
          <Flex><Heading>根标题</Heading></Flex>
          <Grid>
            <Section>
              <Heading level={4}>显式标题</Heading>
              <Content><Heading>正文三级</Heading></Content>
            </Section>
            <Section><Heading>并列二级</Heading></Section>
          </Grid>
          <Content>
            <Panel label="辅助说明">
              <Heading>辅助二级</Heading>
              <Heading level={5} id="辅助手动定位">辅助五级</Heading>
              <Content><Heading>显式内容三级</Heading></Content>
              <Panel><Heading>嵌套辅助二级</Heading></Panel>
              <UIKitRoot>
                <Panel><Heading>独立辅助一级</Heading></Panel>
              </UIKitRoot>
            </Panel>
            <Main>
              <Heading>页面一级</Heading>
              <Section><Heading>页面二级</Heading></Section>
              <Panel><Heading>页面辅助一级</Heading></Panel>
            </Main>
          </Content>
        </Content>
      </>
    ), host)

    const headings = [...host.querySelectorAll('.Heading')]
    expect(headings.map(heading => [heading.tagName, heading.textContent])).toEqual([
      ['H1', '独立标题'],
      ['H1', '根标题'],
      ['H4', '显式标题'],
      ['H3', '正文三级'],
      ['H2', '并列二级'],
      ['H2', '辅助二级'],
      ['H5', '辅助五级'],
      ['H3', '显式内容三级'],
      ['H2', '嵌套辅助二级'],
      ['H1', '独立辅助一级'],
      ['H1', '页面一级'],
      ['H2', '页面二级'],
      ['H1', '页面辅助一级'],
    ])
    expect(host.querySelector('main.Main.Content > .HeadingRegion > h1')?.textContent).toBe('页面一级')
    const panel = host.querySelector('aside.Panel')!
    await expect.poll(() => [...panel.querySelectorAll('.Heading')].map(heading => heading.id)).toEqual([
      '辅助二级', '辅助手动定位', '显式内容三级', '嵌套辅助二级', '独立辅助一级',
    ])
  })

  test('Content 深度超过六级时仍呈现六级标题', () => {
    const host = document.body.appendChild(document.createElement('div'))
    function NestedContent(props: { remaining: number }) {
      return (
        <Content>
          {props.remaining > 1
            ? <NestedContent remaining={props.remaining - 1} />
            : <Heading>最深标题</Heading>}
        </Content>
      )
    }
    dispose = render(() => <NestedContent remaining={7} />, host)
    expect(host.querySelector('h6')?.textContent).toBe('最深标题')
    expect(host.querySelector('.HeadingRegion')?.getAttribute('data-level')).toBe('6')
  })

  test('六种标题等级共用标注规则并恢复最新内容', async () => {
    expectTypeOf<{ children: string }>().toExtend<Partial<HeadingProps>>()
    expectTypeOf<{ level: 'auto' }>().toExtend<Partial<HeadingProps>>()
    expectTypeOf<{ level: 5 }>().toExtend<Partial<HeadingProps>>()
    expectTypeOf<{ level: 6 }>().toExtend<Partial<HeadingProps>>()
    expectTypeOf<{ level: 7 }>().not.toExtend<Partial<HeadingProps>>()
    expectTypeOf<'as'>().toExtend<keyof HeadingProps>()
    expectTypeOf<'id'>().toExtend<keyof HeadingProps>()
    const content = createState('标题原文')
    const description = createState<string | undefined>()
    const display = createState<boolean | undefined>()
    const levels: NonNullable<HeadingProps['level']>[] = [1, 2, 3, 4, 5, 6]
    const host = document.body.appendChild(document.createElement('main'))
    dispose = render(
      () => (
        <>
          <For each={levels}>
            {level => (
              <Heading level={level} label={level === 2 ? description : undefined} descriptionDisplay={val(display)}>
                {content}
              </Heading>
            )}
          </For>
          <ComponentIdentityMarkerStructureViewTrigger />
        </>
      ),
      host,
    )
    const headings = [...host.querySelectorAll<HTMLElement>('.Heading')]
    expect(headings.map(element => element.tagName)).toEqual(['H1', 'H2', 'H3', 'H4', 'H5', 'H6'])
    expect(new Set(headings.slice(3).map(element => getComputedStyle(element).fontSize)).size).toBe(1)
    expect(host.querySelector('.Text')).toBeNull()
    expect(headings.every(element => getComputedStyle(element).visibility === 'visible')).toBe(true)
    const before = headings.map(element => element.getBoundingClientRect().toJSON())
    const control = host.querySelector<HTMLButtonElement>('.ComponentIdentityMarkerStructureViewTrigger')!
    control.click()
    flush()
    await expect
      .poll(
        () =>
          [...document.querySelectorAll('.StructureViewOverlay .label')].filter(
            element => element.textContent === 'Heading',
          ).length,
      )
      .toBe(0)
    expect(headings.every(element => getComputedStyle(element).visibility === 'hidden')).toBe(true)
    expect(headings.map(element => element.getBoundingClientRect().toJSON())).toEqual(before)
    description.set('页面标题')
    content.set('更新后的标题')
    flush()
    await expect
      .poll(() => [...document.querySelectorAll('.StructureViewOverlay .label')].map(element => element.textContent))
      .toContain('页面标题')
    expect(headings.every(element => element.textContent === '更新后的标题')).toBe(true)
    await expect.poll(() => headings.every(element => element.id === '更新后的标题')).toBe(true)
    display.set(false)
    flush()
    await expect
      .poll(() => headings.every(element => getComputedStyle(element.parentElement!).opacity === '0'))
      .toBe(true)
    await expect.poll(() => document.querySelectorAll('.StructureViewOverlay .label').length).toBe(0)
    display.set(undefined)
    flush()
    await expect.poll(() => document.querySelectorAll('.StructureViewOverlay .label').length).toBe(1)
    expect(
      [...document.querySelectorAll('.StructureViewOverlay .label')].some(element =>
        element.textContent?.startsWith('Text'),
      ),
    ).toBe(false)
    const updated = headings.map(element => element.getBoundingClientRect().toJSON())
    control.click()
    flush()
    expect([...host.querySelectorAll('.Heading')]).toEqual(headings)
    expect(headings.every(element => getComputedStyle(element).visibility === 'visible')).toBe(true)
    expect(headings.map(element => element.getBoundingClientRect().toJSON())).toEqual(updated)
    expect(headings.every(element => element.textContent === '更新后的标题')).toBe(true)
  })
})

test('Title 与 Heading 共用公开定义、输入和控制器', () => {
  expect(Title).toBe(Heading)
  expectTypeOf<TitleProps>().toEqualTypeOf<HeadingProps>()
  expectTypeOf<TitleController>().toEqualTypeOf<HeadingController>()
})
