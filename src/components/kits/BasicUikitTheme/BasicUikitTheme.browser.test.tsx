/** 显式主题边界不污染页面，控件不依赖主题容器才能使用。 */
import { afterEach, beforeEach, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createState, flush, render } from '@/foundation'
import { cssRoot } from '@/style-system'
import { BasicUikitTheme, Checkbox, Input, InputRange, Select, TextArea } from '@/index'
import { componentBoundaries } from '../../tools/ComponentIdentityMarker/ComponentIdentityMarker'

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
  style.remove()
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

test('挂载组件规则不附带页面皮肤，采用主题只影响真实边界，卸载不残留', () => {
  const outside = host.appendChild(document.createElement('input'))
  const baseline = [readAppearance(document.documentElement), readAppearance(document.body), readAppearance(outside)]
  cssRoot.mount()
  expect([readAppearance(document.documentElement), readAppearance(document.body), readAppearance(outside)]).toEqual(
    baseline,
  )
  const target = host.appendChild(document.createElement('div'))
  dispose = render(
    () => (
      <BasicUikitTheme label="预览主题">
        <span>正文</span>
      </BasicUikitTheme>
    ),
    target,
  )
  const root = target.querySelector<HTMLElement>('.BasicUikitTheme')!
  expect(root.classList.contains('Block')).toBe(true)
  expect(target.querySelectorAll('.BasicUikitTheme')).toHaveLength(1)
  expect(root.querySelector('.Block')).toBeNull()
  expect(getComputedStyle(root).fontFamily).toContain('system-ui')
  expect(getComputedStyle(root).lineHeight).toBe(`${parseFloat(getComputedStyle(root).fontSize) * 1.5}px`)
  expect(getComputedStyle(root.querySelector('span')!).fontFamily).toBe(getComputedStyle(root).fontFamily)
  expect(getComputedStyle(root).colorScheme).toBe('light')
  expect(getComputedStyle(root).transitionDuration).toBe('0s')
  expect([readAppearance(document.documentElement), readAppearance(document.body), readAppearance(outside)]).toEqual(
    baseline,
  )
  const boundaries = [...componentBoundaries].filter(boundary => target.contains(boundary.start))
  expect(boundaries.map(boundary => boundary.componentName)).toEqual(['BasicUikitTheme', 'Block'])
  const light = getComputedStyle(root).backgroundColor
  document.documentElement.dataset.theme = 'dark'
  expect(getComputedStyle(root).backgroundColor).not.toBe(light)
  expect(getComputedStyle(root).colorScheme).toBe('dark')
  document.documentElement.dataset.theme = 'light'
  dispose()
  dispose = undefined
  expect(target.querySelector('.BasicUikitTheme')).toBeNull()
  expect(boundaries.every(boundary => !componentBoundaries.has(boundary))).toBe(true)
  expect([readAppearance(document.documentElement), readAppearance(document.body), readAppearance(outside)]).toEqual(
    baseline,
  )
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
  expect(host.querySelector('.BasicUikitTheme')).toBeNull()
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
  expect(host.querySelector('.BasicUikitTheme')).toBeNull()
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
