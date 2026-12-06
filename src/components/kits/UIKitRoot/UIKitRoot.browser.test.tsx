/** 应用根自动接入样式与上下文，默认主题不越界，控件仍可独立使用。 */
import { afterEach, beforeEach, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createState, flush, render, useContext } from '@/foundation'
import { cssRoot, rules } from '@/style-system'
import { UIKitRoot, Checkbox, Input, InputRange, NumberInput, Select, TextArea } from '@/index'
import { componentBoundaries } from '../../tools/ComponentIdentityMarker/ComponentIdentityMarker'
import { KitContextRoot, type KitContextNode } from '../kitContext'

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
