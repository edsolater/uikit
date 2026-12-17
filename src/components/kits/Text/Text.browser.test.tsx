/**
 * Text的真实浏览器行为验收。
 *
 * 验证定位框内文字不可见但仍保有真实排版，关闭恢复最新来源。
 *
 * 通过正式FAB和组件入口排除额外状态、旧文本缓存与布局占位。
 */
import { render } from '@solidjs/web'
import { flush } from 'solid-js'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  test,
} from 'vitest'
import { cssRoot } from '@/style-system'
import { createState, Show, Loading, val } from '@/foundation'
import { createRef } from '@/capabilities/createRef'
import {
  getControllers,
  Button,
  Piv,
  ComponentIdentityMarkerStructureViewTrigger,
  Text,
  type TextProps,
  type TextController,
} from '../..'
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

/**
 * 点击正式的组件定位框开关。
 */
function toggleView() {
  document
    .querySelector<HTMLButtonElement>(
      '.ComponentIdentityMarkerStructureViewTrigger',
    )!
    .click()
  flush()
}

describe('Text', () => {
  test('行内文字跟随父级换行方式，段落保留自身的阅读换行', () => {
    const host = document.body.appendChild(document.createElement('main'))
    host.style.textWrap = 'balance'
    dispose = render(() => <><Text inline>行内文字</Text><Text>段落正文</Text></>, host)
    const [inline, paragraph] = host.querySelectorAll('.Text')
    expect(getComputedStyle(inline!).textWrap).toBe('balance')
    expect(getComputedStyle(paragraph!).textWrap).toBe('pretty')
    host.style.textWrap = 'nowrap'
    expect(getComputedStyle(inline!).textWrap).toBe('nowrap')
    expect(getComputedStyle(paragraph!).textWrap).toBe('pretty')
  })

  test('$small 按实例切换相对字号，语气保持独立', () => {
    expectTypeOf<'small'>().not.toExtend<keyof TextProps>()
    if (false) {
      // @ts-expect-error 旧的业务字段不再是 Text 的公开输入。
      ;<Text small>旧名称</Text>
      // @ts-expect-error 外观描述不再作为 Text 的信息语气。
      ;<Text tone="muted">旧外观语气</Text>
    }
    /** 当前实例的字号开关。 */
    const small = createState<boolean | undefined>(true)
    /** 包含两个文字实例的测试容器。 */
    const host = document.body.appendChild(document.createElement('main'))
    host.style.fontSize = '20px'
    dispose = render(() => <>
      <Text $small={small} tone="warning">可切换</Text>
      <Text tone="hint">独立实例</Text>
    </>, host)
    /** 两个文字实例分别持有字号与语气。 */
    const [first, second] = host.querySelectorAll<HTMLElement>('.Text')
    expect(getComputedStyle(first!).fontSize).toBe('16px')
    expect(getComputedStyle(second!).fontSize).toBe('16px')
    /** 首个实例的语气颜色。 */
    const firstColor = getComputedStyle(first!).color
    /** 相邻实例的语气颜色。 */
    const secondColor = getComputedStyle(second!).color
    expect(first!.getAttribute('data-tone')).toBe('warning')
    expect(second!.getAttribute('data-tone')).toBe('hint')
    small.set(false)
    flush()
    expect(getComputedStyle(first!).fontSize).toBe('20px')
    expect(getComputedStyle(second!).fontSize).toBe('16px')
    expect(getComputedStyle(first!).color).toBe(firstColor)
    expect(getComputedStyle(second!).color).toBe(secondColor)
    small.set(true)
    flush()
    expect(getComputedStyle(first!).fontSize).toBe('16px')
    small.set(undefined)
    flush()
    expect(getComputedStyle(first!).fontSize).toBe('20px')
    expect(getComputedStyle(second!).fontSize).toBe('16px')
  })

  test('hint 自带主题配色与相对字号，切换语气和字号逃生后恢复各自默认', () => {
    const root = document.documentElement
    const originalTheme = root.getAttribute('data-theme')
    const tone = createState<'hint' | 'warning' | 'result' | 'normal' | undefined>('hint')
    const small = createState<boolean | undefined>()
    const host = document.body.appendChild(document.createElement('main'))
    host.style.fontSize = '20px'
    host.style.color = 'rgb(80, 90, 100)'
    dispose = render(() => <>
      <Text tone={tone} $small={small}>当前说明</Text>
      <Text tone="hint">相邻提示</Text>
      <Text>普通文字</Text>
    </>, host)
    const [current, neighbor, normal] = [...host.children] as HTMLElement[]
    try {
      root.dataset.theme = 'light'
      const hintColor = getComputedStyle(current).color
      expect(getComputedStyle(current).fontSize).toBe('16px')
      expect(getComputedStyle(neighbor).fontSize).toBe('16px')
      expect(getComputedStyle(normal).fontSize).toBe('20px')
      expect(hintColor).not.toBe(getComputedStyle(normal).color)
      small.set(true)
      flush()
      expect(getComputedStyle(current).fontSize).toBe('16px')
      small.set(false)
      flush()
      expect(getComputedStyle(current).fontSize).toBe('16px')
      for (const value of ['warning', 'result', 'normal', undefined] as const) {
        tone.set(value)
        flush()
        expect(getComputedStyle(current).fontSize).toBe('20px')
        expect(getComputedStyle(current).color).not.toBe(hintColor)
        expect(getComputedStyle(neighbor).color).toBe(hintColor)
        if (value === 'normal' || value === undefined) {
          expect(getComputedStyle(current).color).toBe(getComputedStyle(normal).color)
        }
      }
      small.set(true)
      flush()
      expect(getComputedStyle(current).fontSize).toBe('16px')
      small.set(undefined)
      flush()
      expect(getComputedStyle(current).fontSize).toBe('20px')
      root.dataset.theme = 'dark'
      tone.set('hint')
      flush()
      expect(getComputedStyle(current).color).not.toBe(hintColor)
      expect(getComputedStyle(current).color).toBe(getComputedStyle(neighbor).color)
      expect(getComputedStyle(current).fontSize).toBe('16px')
      host.style.fontSize = '30px'
      flush()
      expect(getComputedStyle(current).fontSize).toBe('24px')
      expect(getComputedStyle(neighbor).fontSize).toBe('24px')
      expect(getComputedStyle(normal).fontSize).toBe('30px')
    } finally {
      if (originalTheme === null) root.removeAttribute('data-theme')
      else root.setAttribute('data-theme', originalTheme)
    }
  })

  test('已登记的组件样式不输出纯数字 CSS 变量名', () => {
    expect(styleHost.textContent).not.toMatch(/--\d+(?=\s*[:)])/)
  })

  test('显式as在创建时固定，后续来源更新文字而不替换根节点', () => {
    const tag = createState<'em' | 'p'>('em')
    const content = createState('原生着重语义')
    if (false) {
      // @ts-expect-error 默认已经是段落，不保留旧 p 字段。
      ;<Text p>旧字段</Text>
      // @ts-expect-error 默认已经是段落，不保留冗余 block 字段。
      ;<Text block>旧字段</Text>
      // @ts-expect-error emphasis 不再作为布尔原生标签开关。
      ;<Text emphasis>旧字段</Text>
      // @ts-expect-error 原生标签为创建配置，不接受 Source。
      ;<Text as={tag}>来源</Text>
    }
    const host = document.body.appendChild(document.createElement('main'))
    dispose = render(() => <>
      <Text as={val(tag)}>{content}</Text>
      <Text strong>快捷重要性</Text>
      <Text strong={false}>默认段落</Text>
      <Text strong as="p">显式段落</Text>
      <Text inline>行内快捷</Text>
      <Text inline={false}>默认段落</Text>
      <Text inline as="p">覆盖行内快捷</Text>
      <Text inline strong>重要性优先于普通行内</Text>
    </>, host)
    expect([...host.children].map(element => element.tagName)).toEqual(['EM', 'STRONG', 'P', 'P', 'SPAN', 'P', 'P', 'STRONG'])
    const element = host.querySelector('.Text')!
    expect(element.tagName).toBe('EM')
    tag.set('p')
    content.set('更新后的内容')
    flush()
    expect(host.querySelector('.Text')).toBe(element)
    expect(element.tagName).toBe('EM')
    expect(element.textContent).toBe('更新后的内容')
  })

  test('组件ref可修改缺省文字和用途，集合只收集受控实例，标签不重建', async () => {
    const [text, receive] = createRef<TextController>()
    const host = document.body.appendChild(document.createElement('main'))
    dispose = render(
      () => (
        <>
          <Text ref={receive} class={undefined} label={undefined} children={undefined} />
          <Text>普通文字</Text>
          <ComponentIdentityMarkerStructureViewTrigger />
        </>
      ),
      host,
    )
    const element = host.querySelector<HTMLElement>('.Text')!
    expect(getControllers(Text).length).toBe(1)
    expect('ref' in getControllers(Text)[0]).toBe(false)
    text.props!('children').set('运行期文字')
    text.props!('class').set('updated-text')
    flush()
    expect(element.textContent).toBe('运行期文字')
    expect(element.classList.contains('updated-text')).toBe(true)
    expect(element.tagName).toBe('P')
    expect(host.querySelector('.Text')).toBe(element)
    toggleView()
    text.props!('label').set('运行期用途')
    flush()
    await expect
      .poll(() =>
        [...document.querySelectorAll('.StructureViewOverlay .label')].some(
          label => label.textContent === '运行期用途',
        ),
      )
      .toBe(true)
    text.props!('label').set('')
    flush()
    await expect
      .poll(
        () => document.querySelectorAll('.StructureViewOverlay .frame').length,
      )
      .toBe(0)
    expect(getComputedStyle(element).visibility).toBe('hidden')
    dispose()
    dispose = undefined
    expect(getControllers(Text).length).toBe(0)
  })

  test('定位框隐藏文字但保留尺寸与节点，隐藏期间继续更新并恢复最新内容', async () => {
    const content = createState('原文字')
    const showFab = createState(false)
    const host = document.body.appendChild(document.createElement('main'))
    dispose = render(
      () => (
        <>
          <Text descriptionDisplay style={{ display: 'inline-block' }}>
            {content}
          </Text>
          <Piv as="span" style={{ display: 'inline-block' }}>
            {content}
          </Piv>
          <Button>按钮原文字</Button>
          <Show when={val(showFab)}>
            <ComponentIdentityMarkerStructureViewTrigger />
          </Show>
        </>
      ),
      host,
    )
    const text = host.querySelector<HTMLElement>('.Text')!
    const reference = text.nextElementSibling!
    const button = host.querySelector('button')!
    const before = text.getBoundingClientRect().toJSON()
    expect(getComputedStyle(text).visibility).toBe('visible')
    showFab.set(true)
    flush()
    expect(getComputedStyle(text).visibility).toBe('visible')

    toggleView()
    await expect.poll(() => getComputedStyle(text).visibility).toBe('hidden')
    await expect
      .poll(() =>
        [...document.querySelectorAll('.StructureViewOverlay .label')].some(
          element => element.textContent === '',
        ),
      )
      .toBe(true)
    expect(text.textContent).toBe('原文字')
    expect(text.getBoundingClientRect().toJSON()).toEqual(before)
    expect(button.textContent).toBe('按钮原文字')
    expect(getComputedStyle(button).visibility).toBe('visible')

    content.set('隐藏期间更新后的更长文字')
    flush()
    expect(text.textContent).toBe('隐藏期间更新后的更长文字')
    expect(getComputedStyle(text).visibility).toBe('hidden')
    expect(text.getBoundingClientRect().width).toBe(
      reference.getBoundingClientRect().width,
    )
    expect(text.getBoundingClientRect().width).toBeGreaterThan(before.width)
    const updated = text.getBoundingClientRect().toJSON()
    toggleView()
    expect(host.querySelector('.Text')).toBe(text)
    expect(getComputedStyle(text).visibility).toBe('visible')
    expect(text.textContent).toBe('隐藏期间更新后的更长文字')
    expect(text.getBoundingClientRect().toJSON()).toEqual(updated)

    toggleView()
    expect(getComputedStyle(text).visibility).toBe('hidden')
    showFab.set(false)
    flush()
    expect(getComputedStyle(text).visibility).toBe('visible')
    expect(text.textContent).toBe('隐藏期间更新后的更长文字')
  })

  test('默认段落，inline使用行内，显式as优先且保留说明协议', async () => {
    const description = createState<string | undefined>('当前说明')
    const host = document.body.appendChild(document.createElement('main'))
    dispose = render(
      () => (
        <>
          <Text descriptionDisplay>段落文字</Text>
          <Text inline={false} descriptionDisplay>
            段落说明
          </Text>
          <Text as="strong" descriptionDisplay>
            显式原生重要性
          </Text>
          <Text inline label={description}>
            说明
          </Text>
          <Text descriptionDisplay>
            {42}
          </Text>
          <ComponentIdentityMarkerStructureViewTrigger />
        </>
      ),
      host,
    )
    expect([...host.children].map(element => element.tagName)).toEqual([
      'P',
      'P',
      'STRONG',
      'SPAN',
      'P',
      'BUTTON',
    ])
    toggleView()
    await expect
      .poll(() =>
        [...document.querySelectorAll('.StructureViewOverlay .label')].map(
          element => element.textContent,
        ),
      )
      .toContain('当前说明')
    expect(
      [...document.querySelectorAll('.StructureViewOverlay .label')].some(
        element => element.textContent === 'Text · 当前说明',
      ),
    ).toBe(false)
    description.set('更新后的说明')
    flush()
    await expect
      .poll(() =>
        [...document.querySelectorAll('.StructureViewOverlay .label')].map(
          element => element.textContent,
        ),
      )
      .toContain('更新后的说明')
    description.set('')
    flush()
    await expect
      .poll(
        () =>
          [...document.querySelectorAll('.StructureViewOverlay .label')].filter(
            element => element.textContent === '',
          ).length,
      )
      .toBe(4)
    description.set(undefined)
    flush()
    await expect
      .poll(
        () =>
          [...document.querySelectorAll('.StructureViewOverlay .label')].filter(
            element => element.textContent === '',
          ).length,
      )
      .toBe(4)
    expect(
      [...host.querySelectorAll('.Text')].every(
        element => getComputedStyle(element).visibility === 'hidden',
      ),
    ).toBe(true)
    expect([...host.querySelectorAll('p.Text')].at(-1)?.textContent).toBe('42')
  })

  test('无名时默认无框，实例标签动态更新且显式开关优先', async () => {
    const description = createState<string | undefined>()
    const display = createState<boolean | undefined>()
    const host = document.body.appendChild(document.createElement('main'))
    dispose = render(
      () => (
        <>
          <Text label={description} descriptionDisplay={val(display)}>
            动态说明文字
          </Text>
          <ComponentIdentityMarkerStructureViewTrigger />
        </>
      ),
      host,
    )
    const text = host.querySelector<HTMLElement>('.Text')!
    expect(getComputedStyle(text).opacity).toBe('1')
    toggleView()
    await expect
      .poll(
        () => document.querySelectorAll('.StructureViewOverlay .frame').length,
      )
      .toBe(0)
    expect(
      document.querySelectorAll('.StructureViewOverlay .label'),
    ).toHaveLength(0)
    description.set('用途')
    flush()
    await expect.poll(() => getComputedStyle(text).opacity).toBe('1')
    await expect
      .poll(
        () =>
          document.querySelector('.StructureViewOverlay .label')?.textContent,
      )
      .toBe('用途')
    display.set(false)
    flush()
    await expect.poll(() => getComputedStyle(text).opacity).toBe('0')
    description.set('')
    display.set(true)
    flush()
    await expect
      .poll(
        () =>
          document.querySelector('.StructureViewOverlay .label')?.textContent,
      )
      .toBe('')
    display.set(undefined)
    flush()
    await expect
      .poll(
        () => document.querySelectorAll('.StructureViewOverlay .frame').length,
      )
      .toBe(0)
    let resolveDescription!: (value: string) => void
    description.set(
      new Promise<string>(resolve => {
        resolveDescription = resolve
      }),
    )
    flush()
    resolveDescription('异步用途')
    await expect
      .poll(
        () =>
          document.querySelector('.StructureViewOverlay .label')?.textContent,
      )
      .toBe('异步用途')
    toggleView()
    await expect.poll(() => getComputedStyle(text).opacity).toBe('1')
    expect(text.textContent).toBe('动态说明文字')
  })
})

/** 正常无障碍名称消费 Source，不受定位框显示选择控制。 */
test('关闭定位框显示仍等待异步用途，并在完成后绑定无障碍名称', async () => {
  let resolveDescription!: (value: string) => void
  const description = new Promise<string>(resolve => {
    resolveDescription = resolve
  })
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(
    () => (
      <Loading fallback={<Piv>等待用途</Piv>}>
        <Text label={['实例', description]} descriptionDisplay={false}>
          异步内容
        </Text>
      </Loading>
    ),
    host,
  )
  expect(host.textContent).toBe('等待用途')
  resolveDescription('异步用途')
  await expect
    .poll(() => host.querySelector('.Text')?.getAttribute('aria-label'))
    .toBe('实例 异步用途')
  expect(host.textContent).toBe('异步内容')
})
