/** 应用根自动接入样式与上下文，默认主题不越界，控件仍可独立使用。 */
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import type { CDPSession } from '@vitest/browser-playwright'
import { createState, flush, render, useContext } from '@/foundation'
import { cssRoot, rules } from '@/style-system'
import { UIKitRoot, Checkbox, Input, InputRange, NumberInput, Select, TextArea } from '@/index'
import { componentBoundaries } from '../../tools/kit'
import { KitContextRoot, type KitContextNode } from '../../tools/kit'

let host: HTMLElement
let style: HTMLStyleElement
let dispose: (() => void) | undefined
let previousTheme: string | null

beforeEach(() => {
  previousTheme = document.documentElement.getAttribute('data-theme')
  document.documentElement.dataset.theme = 'light'
  host = document.body.appendChild(document.createElement('main'))
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
})

afterEach(() => {
  dispose?.()
  dispose = undefined
  host.remove()
  document.getElementById('css-root')?.remove()
  if (previousTheme === null) document.documentElement.removeAttribute('data-theme')
  else document.documentElement.setAttribute('data-theme', previousTheme)
})

/** 比较可见默认值，识别隐藏在包入口中的全局皮肤和动效。 */
function readAppearance(element: Element) {
  const value = getComputedStyle(element)
  return {
    font: value.fontFamily,
    color: value.color,
    background: value.backgroundColor,
    radius: value.borderRadius,
    transition: value.transitionDuration,
    scrollbar: value.scrollbarWidth,
  }
}

test('无手工宿主即可接入，根外观不越界，卸载保留文档级样式', () => {
  style.remove()
  expect(document.getElementById('css-root')).toBeNull()
  const outside = host.appendChild(document.createElement('input'))
  const baseline = [readAppearance(document.documentElement), readAppearance(document.body), readAppearance(outside)]
  const target = host.appendChild(document.createElement('div'))
  target.style.lineHeight = '27px'
  dispose = render(
    () => (
      <UIKitRoot label="预览主题">
        <span>正文</span>
      </UIKitRoot>
    ),
    target,
  )
  const root = target.querySelector<HTMLElement>('.UIKitRoot')!
  const sharedStyle = document.querySelector<HTMLStyleElement>('style#css-root')!
  expect(sharedStyle).not.toBeNull()
  expect(sharedStyle.sheet!.cssRules.length).toBeGreaterThan(0)
  expect(target.querySelectorAll('.UIKitRoot')).toHaveLength(1)
  expect(target.firstElementChild).toBe(root)
  expect(parseFloat(getComputedStyle(root).minBlockSize)).toBe(window.innerHeight)
  expect(getComputedStyle(root).fontFamily).toContain('system-ui')
  expect(getComputedStyle(root).lineHeight).toBe(getComputedStyle(target).lineHeight)
  expect(getComputedStyle(root.querySelector('span')!).fontFamily).toBe(getComputedStyle(root).fontFamily)
  expect(getComputedStyle(root).colorScheme).toBe('light')
  expect(getComputedStyle(root).transitionDuration).toBe('0s')
  expect([readAppearance(document.documentElement), readAppearance(document.body), readAppearance(outside)]).toEqual(
    baseline,
  )
  const boundaries = [...componentBoundaries].filter(boundary => target.contains(boundary.start))
  expect(boundaries.map(boundary => boundary.componentName)).toEqual(['UIKitRoot'])
  const light = getComputedStyle(root).backgroundColor
  document.documentElement.dataset.theme = 'dark'
  expect(getComputedStyle(root).backgroundColor).not.toBe(light)
  expect(getComputedStyle(root).colorScheme).toBe('dark')
  document.documentElement.dataset.theme = 'light'
  dispose()
  dispose = undefined
  expect(target.querySelector('.UIKitRoot')).toBeNull()
  expect(document.querySelector('style#css-root')).toBe(sharedStyle)
  expect(boundaries.every(boundary => !componentBoundaries.has(boundary))).toBe(true)
  expect([readAppearance(document.documentElement), readAppearance(document.body), readAppearance(outside)]).toEqual(
    baseline,
  )
})

test('子内容初始化前已有样式与上下文，多根和嵌套根共用宿主但不共用上下文', () => {
  style.textContent = '.borrowed-prefix { color: red }'
  const measurements = new Map<string, { context: KitContextNode; width: string }>()
  const probe = host.appendChild(document.createElement('div'))
  probe.className = 'RootInitializationProbe'
  const handle = rules('.RootInitializationProbe', { width: '62px' })
  function Probe(props: { name: string }) {
    measurements.set(props.name, {
      context: useContext(KitContextRoot),
      width: getComputedStyle(probe).width,
    })
    return <span>{props.name}</span>
  }
  try {
    dispose = render(() => <>
      <UIKitRoot>
        <Probe name="outer-before" />
        <UIKitRoot><Probe name="inner" /></UIKitRoot>
        <Probe name="outer-after" />
      </UIKitRoot>
      <UIKitRoot><Probe name="sibling" /></UIKitRoot>
    </>, host)
    expect(document.querySelectorAll('style#css-root')).toHaveLength(1)
    expect(document.getElementById('css-root')).toBe(style)
    expect(style.textContent).toContain('.borrowed-prefix')
    for (const measurement of measurements.values()) {
      expect(measurement.context.isRoot).toBe(true)
      expect(measurement.width).toBe('62px')
    }
    expect(measurements.size).toBe(4)
    expect(measurements.get('outer-before')!.context).toBe(measurements.get('outer-after')!.context)
    expect(measurements.get('inner')!.context).not.toBe(measurements.get('outer-before')!.context)
    expect(measurements.get('sibling')!.context).not.toBe(measurements.get('outer-before')!.context)
    expect(measurements.get('sibling')!.context).not.toBe(measurements.get('inner')!.context)
    dispose()
    dispose = undefined
    expect(style.isConnected).toBe(true)
    expect(style.textContent).toContain('.borrowed-prefix')
  } finally {
    handle.remove()
  }
})

test('根内普通鼠标拖动不选字，Alt 拖选与根外原生选字可用', async () => {
  const firstRoot = createState(true)
  const outside = host.appendChild(document.createElement('span'))
  outside.textContent = '根外原生选字'
  const target = host.appendChild(document.createElement('div'))

  dispose = render(() => (
    <>
      <UIKitRoot if={firstRoot}><span>第一个应用根</span></UIKitRoot>
      <UIKitRoot><span>需要按住 Alt 拖选的文字</span></UIKitRoot>
    </>
  ), target)
  const first = target.querySelectorAll('span')[0]!
  const second = target.querySelectorAll('span')[1]!

  function drag(element: HTMLElement) {
    const selection = document.getSelection()!
    selection.removeAllRanges()
    const rect = element.getBoundingClientRect()
    return userEvent.dragAndDrop(element, element, {
      sourcePosition: { x: 1, y: rect.height / 2 },
      targetPosition: { x: rect.width - 1, y: rect.height / 2 },
    })
  }

  await drag(first)
  expect(document.getSelection()?.toString()).toBe('')
  firstRoot.set(false)
  flush()
  await drag(second)
  expect(document.getSelection()?.toString()).toBe('')

  await userEvent.keyboard('{Alt>}')
  await drag(second)
  await userEvent.keyboard('{/Alt}')
  expect(document.getSelection()?.toString()).toContain('拖选')
  await drag(second)
  expect(document.getSelection()?.toString()).toBe('')
  await drag(outside)
  expect(document.getSelection()?.toString()).toContain('原生')
})

test.each([
  { name: '左拖前点按，超过一秒仍可完成当前选区', delay: 999, midDrag: false, editor: false },
  { name: '一秒内只授权第一次左拖', delay: 0, midDrag: false, editor: false },
  { name: '先点按再左拖链接文字', delay: 0, midDrag: false, editor: false, link: true },
  { name: '一秒后点按授权失效', delay: 1001, midDrag: false, editor: false },
  { name: '左拖中途点按，立刻从起点选字', delay: 0, midDrag: true, editor: false },
  { name: '输入框左拖中途点按', delay: 0, midDrag: true, editor: true },
])('Alt 配合左拖：$name', async ({ delay, midDrag, editor, link }) => {
  dispose = render(() => (
    <UIKitRoot>
      {editor ? <Input htmlProps={{ value: 'abcdefgh' }} /> : link ? <a href='#'>甲乙丙丁戊己庚辛壬癸</a> : <span>甲乙丙丁戊己庚辛壬癸</span>}
    </UIKitRoot>
  ), host)
  const target = host.querySelector<HTMLInputElement>('input') ?? host.querySelector('span, a')!
  const rect = target.getBoundingClientRect()
  const frame = window.frameElement?.getBoundingClientRect()
  const start = (frame?.left ?? 0) + rect.left + (editor ? target.clientLeft + parseFloat(getComputedStyle(target).paddingLeft) : 1)
  const middle = start + (editor ? 35 : rect.width / 2)
  const end = start + (editor ? 85 : rect.width - 2)
  const y = (frame?.top ?? 0) + rect.top + rect.height / 2
  const session = (await cdp()) as CDPSession
  let now = 100
  const clock = vi.spyOn(window.performance, 'now').mockImplementation(() => now)
  onTestFinished(() => clock.mockRestore())
  function mouse(type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number, pressed: boolean) {
    return session.send('Input.dispatchMouseEvent', {
      type, button: pressed || type === 'mouseReleased' ? 'left' : 'none', buttons: pressed ? 1 : 0,
      x, y, clickCount: type === 'mouseMoved' ? 0 : 1,
    })
  }
  function selectedText() {
    return target instanceof HTMLInputElement
      ? target.value.slice(target.selectionStart!, target.selectionEnd!)
      : document.getSelection()?.toString()
  }

  await mouse('mouseMoved', start, false)
  if (!midDrag) await userEvent.keyboard('{Alt}')
  now += delay
  await mouse('mousePressed', start, true)
  if (delay === 999) now += 1000
  await mouse('mouseMoved', middle, true)
  if (midDrag) {
    expect(selectedText()).toBe('')
    await userEvent.keyboard('{Alt}')
    expect(selectedText()).toContain(editor ? 'bc' : '甲乙丙')
  }
  await mouse('mouseMoved', end, true)
  await mouse('mouseReleased', end, false)
  if (delay > 1000) expect(selectedText()).toBe('')
  else expect(selectedText()).toContain(editor ? 'cdefg' : '甲乙丙丁戊己庚辛壬癸')

  if (link) return
  if (target instanceof HTMLInputElement) target.setSelectionRange(0, 0)
  else document.getSelection()?.removeAllRanges()
  await mouse('mousePressed', start, true)
  await mouse('mouseMoved', end, true)
  await mouse('mouseReleased', end, false)
  expect(selectedText()).toBe('')
})

test.each([
  { name: '正文正向', reverse: false, editor: false },
  { name: '正文反向', reverse: true, editor: false },
  { name: '文本输入框', reverse: true, editor: true },
])('只用右键即可拖选：$name', async ({ reverse, editor }) => {
  dispose = render(() => (
    <UIKitRoot>
      {editor ? <Input htmlProps={{ value: 'abcdefgh' }} /> : <span><b>甲乙丙</b><i>丁戊己</i></span>}
    </UIKitRoot>
  ), host)
  const target = host.querySelector<HTMLInputElement>('input') ?? host.querySelector('span')!
  const rect = target.getBoundingClientRect()
  const frame = window.frameElement?.getBoundingClientRect()
  const style = getComputedStyle(target)
  const left = (frame?.left ?? 0) + rect.left + (editor ? target.clientLeft + parseFloat(style.paddingLeft) : 0)
  const right = left + (editor ? 85 : rect.width - 1)
  const y = (frame?.top ?? 0) + rect.top + rect.height / 2
  const [start, end] = reverse ? [right, left] : [left, right]
  const session = (await cdp()) as CDPSession
  const menuEvents: MouseEvent[] = []
  const trackMenu = (event: MouseEvent) => menuEvents.push(event)
  document.addEventListener('contextmenu', trackMenu)
  onTestFinished(() => document.removeEventListener('contextmenu', trackMenu))
  function rightMouse(type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number) {
    return session.send('Input.dispatchMouseEvent', {
      type, button: 'right', buttons: type === 'mouseReleased' ? 0 : 2, x, y, clickCount: type === 'mouseMoved' ? 0 : 1,
    })
  }
  function selectedText() {
    return target instanceof HTMLInputElement
      ? target.value.slice(target.selectionStart!, target.selectionEnd!)
      : document.getSelection()?.toString()
  }

  await rightMouse('mousePressed', start)
  await rightMouse('mouseMoved', end)
  const draggedText = selectedText()
  if (editor) expect(draggedText).toContain('cdefg')
  else expect(draggedText).toBe('甲乙丙丁戊己')
  await rightMouse('mouseReleased', end)
  expect(selectedText()).toBe(draggedText)
  expect(menuEvents.map(event => event.defaultPrevented)).toEqual([true])
  if (target instanceof HTMLInputElement) expect(target.selectionDirection).toBe('backward')

  await rightMouse('mousePressed', end)
  await rightMouse('mouseMoved', end + 1)
  await rightMouse('mouseReleased', end + 1)
  expect(menuEvents.map(event => event.defaultPrevented)).toEqual([true, false])
})

test.each([
  { name: '先松左键', firstRelease: 'left', switchFromRightDrag: false },
  { name: '先松右键', firstRelease: 'right', switchFromRightDrag: false },
  { name: '从纯右拖切换', firstRelease: 'left', switchFromRightDrag: true },
])('按住右键后用左键拖选：$name', async ({ firstRelease, switchFromRightDrag }) => {
  dispose = render(() => <UIKitRoot><span>按住右键可以拖选这段文字</span></UIKitRoot>, host)
  const text = host.querySelector('span')!
  const rect = text.getBoundingClientRect()
  const frame = window.frameElement?.getBoundingClientRect()
  const startX = (frame?.left ?? 0) + rect.left + 1
  const endX = startX + rect.width - 2
  const y = (frame?.top ?? 0) + rect.top + rect.height / 2
  const session = (await cdp()) as CDPSession
  const selection = document.getSelection()!
  const menus: MouseEvent[] = []
  const menuListener = (event: MouseEvent) => menus.push(event)
  document.addEventListener('contextmenu', menuListener)
  onTestFinished(() => document.removeEventListener('contextmenu', menuListener))
  function mouse(type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', button: 'left' | 'right', buttons: number, x = startX, mouseY = y) {
    return session.send('Input.dispatchMouseEvent', { type, button, buttons, x, y: mouseY, clickCount: type === 'mouseMoved' ? 0 : 1 })
  }

  await mouse('mousePressed', 'right', 2)
  await mouse('mouseReleased', 'right', 0)
  expect(selection.toString()).toBe('')
  expect(menus.map(event => event.defaultPrevented)).toEqual([false])

  await mouse('mousePressed', 'right', 2)
  let leftStart = startX
  if (switchFromRightDrag) {
    await mouse('mouseMoved', 'right', 2, startX + rect.width * 0.65)
    expect(selection.toString()).toContain('按住右键')
    leftStart += rect.width / 4
    await mouse('mouseMoved', 'right', 2, leftStart)
  }
  await mouse('mousePressed', 'left', 3, leftStart)
  await mouse('mouseMoved', 'left', 3, endX)
  if (firstRelease === 'left') {
    await mouse('mouseReleased', 'left', 2, endX)
    await mouse('mouseReleased', 'right', 0, endX)
  } else {
    await mouse('mouseReleased', 'right', 1, endX)
    await mouse('mouseReleased', 'left', 0, endX)
  }
  expect(selection.toString()).toContain('可以拖选')
  expect(menus.map(event => event.defaultPrevented)).toEqual([false, true])

  selection.removeAllRanges()
  await mouse('mousePressed', 'right', 2)
  await mouse('mouseReleased', 'right', 0)
  expect(menus.map(event => event.defaultPrevented)).toEqual([false, true, false])
  await mouse('mousePressed', 'left', 1)
  await mouse('mouseMoved', 'left', 1, endX)
  await mouse('mouseReleased', 'left', 0, endX)
  expect(selection.toString()).toBe('')

  const outside = document.createElement('div')
  outside.textContent = '根外仍保留右键菜单'
  host.prepend(outside)
  const outsideY = (frame?.top ?? 0) + outside.getBoundingClientRect().top + 4
  await mouse('mousePressed', 'right', 2, startX, outsideY)
  await mouse('mouseReleased', 'right', 0, startX, outsideY)
  expect(menus.at(-1)?.target).toBe(outside)
  expect(menus.map(event => event.defaultPrevented)).toEqual([false, true, false, false])
})

test('输入框禁止普通鼠标选字，仍可定位、键入、用键盘或按住 Alt 选字', async () => {
  dispose = render(() => (
    <UIKitRoot>
      <Input htmlProps={{ value: 'abcd' }} />
      <NumberInput value="5212" showSlider={false} onInput={() => {}} />
    </UIKitRoot>
  ), host)
  const [input, numberInput] = host.querySelectorAll<HTMLInputElement>('input')

  function dragText(element: HTMLInputElement) {
    const layout = getComputedStyle(element)
    const y = element.getBoundingClientRect().height / 2
    const x = Number.parseFloat(layout.paddingLeft) + Number.parseFloat(layout.borderLeftWidth) + 1
    return userEvent.dragAndDrop(element, element, {
      sourcePosition: { x, y },
      targetPosition: { x: x + 100, y },
    })
  }

  await dragText(input!)
  expect(input!.selectionStart).toBe(input!.selectionEnd)
  expect(document.activeElement).toBe(input)
  await userEvent.keyboard('e')
  expect(input!.value).toBe('abcde')
  await userEvent.keyboard('{Control>}a{/Control}')
  expect([input!.selectionStart, input!.selectionEnd]).toEqual([0, 5])

  await dragText(numberInput!)
  await userEvent.keyboard('3')
  expect(numberInput!.value).toBe('52123')
  await userEvent.keyboard('{Alt>}')
  await dragText(numberInput!)
  await userEvent.keyboard('{/Alt}6')
  expect(numberInput!.value).toBe('6')
})

test('控件在主题外共用禁用淡化材料，状态恢复时撤回淡化', () => {
  const disabled = createState(true)
  cssRoot.mount()
  dispose = render(
    () => (
      <>
        <Input htmlProps={{ disabled }} />
        <TextArea value="正文" disabled={disabled} onInput={() => {}} />
        <Select value="a" disabled={disabled} options={[{ value: 'a', label: '甲' }]} onChange={() => {}} />
        <Checkbox label="确认" checked={false} disabled={disabled} onChange={() => {}} />
        <InputRange htmlProps={{ disabled }} />
      </>
    ),
    host,
  )
  const controls = [
    ...host.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      '.Input, .TextArea, .Select, .Checkbox-input, .InputRange',
    ),
  ]
  expect(controls).toHaveLength(5)
  expect(host.querySelector('.UIKitRoot')).toBeNull()
  for (const control of controls) {
    expect(control.disabled).toBe(true)
    expect(Number(getComputedStyle(control).opacity)).toBeCloseTo(0.48)
  }
  disabled.set(false)
  flush()
  for (const control of controls) {
    expect(control.disabled).toBe(false)
    expect(getComputedStyle(control).opacity).toBe('1')
  }
})

test('控件在主题外独立提供尺寸、多行行为、选择面板与键盘焦点反馈', async () => {
  cssRoot.mount()
  dispose = render(
    () => (
      <>
        <Input htmlProps={{ placeholder: '名称' }} />
        <TextArea value="多行正文" onInput={() => {}} />
        <Select value="a" options={[{ value: 'a', label: '甲' }]} onChange={() => {}} />
        <Checkbox label="确认" checked={false} onChange={() => {}} />
        <Input htmlProps={{ disabled: true }} />
      </>
    ),
    host,
  )
  expect(host.querySelector('.UIKitRoot')).toBeNull()
  const input = host.querySelector<HTMLInputElement>('.Input')!
  const textarea = host.querySelector<HTMLTextAreaElement>('textarea')!
  const select = host.querySelector<HTMLSelectElement>('select')!
  const checkbox = host.querySelector<HTMLInputElement>('[type="checkbox"]')!
  expect(parseFloat(getComputedStyle(input).paddingBlockStart)).toBeGreaterThan(0)
  expect(parseFloat(getComputedStyle(input).borderWidth)).toBeGreaterThan(0)
  expect(getComputedStyle(textarea).resize).toBe('vertical')
  expect(getComputedStyle(textarea).fieldSizing).toBe('content')
  expect(parseFloat(getComputedStyle(select).minHeight)).toBeGreaterThan(0)
  expect(parseFloat(getComputedStyle(checkbox).width)).toBe(parseFloat(getComputedStyle(checkbox).fontSize))
  expect(getComputedStyle(host.querySelector('.Input:disabled')!).cursor).toBe('not-allowed')
  await userEvent.tab()
  expect(document.activeElement).toBe(input)
  expect(getComputedStyle(input).boxShadow).not.toBe('none')
  await userEvent.tab()
  expect(document.activeElement).toBe(textarea)
  expect(getComputedStyle(textarea).outlineStyle).toBe('solid')
  await userEvent.tab()
  expect(document.activeElement).toBe(select)
  expect(getComputedStyle(select).outlineStyle).toBe('solid')
  if (CSS.supports('appearance', 'base-select')) {
    expect(getComputedStyle(select).appearance).toBe('base-select')
    expect(getComputedStyle(select, '::picker(select)').appearance).toBe('base-select')
  }
})
