/**
 * NumberInput 的真实浏览器验证。
 *
 * 从用户键入、字段关联、背景拖动与发布时机观察契约。
 *
 * 原生有效性、指针捕获和实际样式均由浏览器执行。
 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import '@/css/uikit-root.css'
import { createState, flush, render, val } from '@/foundation'
import { cssRoot, cssTokenName } from '@/style-system'
import { ComponentIdentityMarkerStructureViewTrigger } from '../../tools/kit/ComponentIdentityMarker/ComponentIdentityMarkerStructureViewTrigger'
import { Field } from '../Field/Field'
import { NumberInput } from './NumberInput'
import type { NumberInputController, NumberInputMode } from './NumberInput.prop'
import type { NumberInputStep } from './numeric-control'

/** 每项测试在独立宿主和正式的 Style System 下运行。 */
let host: HTMLElement
let style: HTMLStyleElement
let dispose: VoidFunction | undefined

beforeEach(() => {
  host = document.body.appendChild(document.createElement('main'))
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
})

afterEach(() => {
  dispose?.()
  dispose = undefined
  host.remove()
  style.remove()
})

test('Controller 在同一个输入框上换接引用和输入回调', () => {
  let controller!: NumberInputController
  const first = vi.fn()
  const next = vi.fn()
  const receive = vi.fn()
  dispose = render(() => (
    <NumberInput value="1" onInput={first} ref={current => { controller = current }} />
  ), host)
  const input = host.querySelector('input')!
  controller.props('inputRef').set(() => receive)
  controller.props('onInput').set(() => next)
  flush()
  expect(receive).toHaveBeenCalledWith(input)
  input.value = '2'
  input.dispatchEvent(new InputEvent('input', { bubbles: true }))
  expect(next).toHaveBeenCalledWith('2', true)
  expect(first).not.toHaveBeenCalled()
})

test.each([false, true])('范围来源贯穿验证与背景计算，启用 Controller：%s', enableController => {
  const mode = createState<NumberInputMode>('natural')
  const minimum = createState(-5)
  const maximum = createState(20)
  const sliderMaximum = createState(10)
  const value = createState('5')
  const disabled = createState(false)
  const required = createState(false)
  const size = createState<'standard' | 'compact'>('standard')
  dispose = render(() => <NumberInput value={value} mode={mode} min={minimum} max={maximum}
    sliderMax={sliderMaximum} disabled={disabled} required={required} size={size}
    ref={enableController ? () => {} : undefined} onInput={() => {}} />, host)
  const input = host.querySelector('input')!
  const surface = host.querySelector<HTMLElement>('[data-uikit-number-input]')!
  const progress = () => parseFloat(surface.style.getPropertyValue(cssTokenName('number-input-progress')))
  expect(input.min).toBe('0')
  expect(input.max).toBe('20')
  expect(progress()).toBeCloseTo(50)
  expect(surface.hasAttribute('data-number-negative')).toBe(false)
  expect(surface.getAttribute('data-number-size')).toBe('standard')
  expect([input.disabled, input.required]).toEqual([false, false])
  expect(getComputedStyle(input).cursor).toBe('text')
  maximum.set(8)
  flush()
  expect(input.max).toBe('8')
  expect(progress()).toBeCloseTo(62.5)
  sliderMaximum.set(6)
  flush()
  expect(progress()).toBeCloseTo(100 * 5 / 6)
  mode.set('positive')
  flush()
  expect(input.min).toBe('1')
  expect(progress()).toBeCloseTo(80)
  minimum.set(3)
  flush()
  expect(input.min).toBe('3')
  expect(progress()).toBeCloseTo(100 * 2 / 3)
  mode.set('negative')
  minimum.set(-40)
  maximum.set(-1)
  sliderMaximum.set(-1)
  value.set('-5')
  disabled.set(true)
  required.set(true)
  size.set('compact')
  flush()
  expect(surface.getAttribute('data-number-negative')).toBe('true')
  expect(surface.getAttribute('data-number-disabled')).toBe('true')
  expect(surface.getAttribute('data-number-size')).toBe('compact')
  expect([input.disabled, input.required]).toEqual([true, true])
  expect(getComputedStyle(input).cursor).toBe('not-allowed')
  expect(progress()).toBeCloseTo(100 * 4 / 39)
})

test('关闭背景时不读取异步滑块范围，开启后跟随完成范围并在关闭时清空进度', async () => {
  const minimumRequest = Promise.withResolvers<number>()
  const maximumRequest = Promise.withResolvers<number>()
  const minimumValue = createState(minimumRequest.promise)
  const maximumValue = createState(maximumRequest.promise)
  const showSlider = createState(false)
  let minimumReads = 0
  let maximumReads = 0
  const sliderMin = createState(() => {
    minimumReads++
    return val(minimumValue)
  })
  const sliderMax = createState(() => {
    maximumReads++
    return val(maximumValue)
  })
  dispose = render(() => (
    <NumberInput
      value="5"
      showSlider={showSlider}
      sliderMin={sliderMin}
      sliderMax={sliderMax}
      ref={() => {}}
      onInput={() => {}}
      shadowProps={{ style: { [cssTokenName('number-input-progress')]: '25%' } }}
    />
  ), host)
  const surface = host.querySelector<HTMLElement>('[data-uikit-number-input]')!
  const progress = () => surface.style.getPropertyValue(cssTokenName('number-input-progress'))
  expect(progress()).toBe('')
  expect([minimumReads, maximumReads]).toEqual([0, 0])
  minimumRequest.resolve(0)
  maximumRequest.resolve(10)
  showSlider.set(true)
  await expect.poll(progress).toBe('50%')
  expect(minimumReads).toBeGreaterThan(0)
  expect(maximumReads).toBeGreaterThan(0)
  const consumed = [minimumReads, maximumReads]

  showSlider.set(false)
  minimumValue.set(new Promise<number>(() => {}))
  maximumValue.set(new Promise<number>(() => {}))
  flush()
  expect(progress()).toBe('')
  expect([minimumReads, maximumReads]).toEqual(consumed)

  // 关闭背景后，方向键使用实际输入范围，不等待滑块的范围。
  const input = host.querySelector('input')!
  await userEvent.click(input)
  await userEvent.keyboard('{ArrowUp}')
  expect(input.value).toBe('6')
  expect([minimumReads, maximumReads]).toEqual(consumed)
})

test('原生步长按整数模式和显式覆盖短路读取，只有默认分支消费交互步长', () => {
  const mode = createState<NumberInputMode | undefined>('natural')
  const explicitValue = createState<number | 'any' | undefined>('any')
  const stepValue = createState<NumberInputStep | undefined>(2)
  let explicitReads = 0
  let stepReads = 0
  const inputStep = createState(() => {
    explicitReads++
    return val(explicitValue)
  })
  const step = createState(() => {
    stepReads++
    return val(stepValue)
  })
  dispose = render(() => <NumberInput value="3" mode={mode} inputStep={inputStep}
    step={step} showSlider={false} ref={() => {}} onInput={() => {}} />, host)
  const input = host.querySelector('input')!
  expect(input.step).toBe('1')
  expect([explicitReads, stepReads]).toEqual([0, 0])

  mode.set(undefined)
  flush()
  expect(input.step).toBe('any')
  expect(explicitReads).toBe(1)
  expect(stepReads).toBe(0)

  explicitValue.set(undefined)
  flush()
  expect(input.step).toBe('0.2')
  expect(stepReads).toBe(1)
  stepValue.set(4)
  flush()
  expect(input.step).toBe('0.4')
  expect(stepReads).toBe(2)

  // 覆盖分支与脏的默认来源同时更新，不应等待或求值已不再选中的来源。
  explicitValue.set('any')
  stepValue.set(new Promise<NumberInputStep | undefined>(() => {}))
  flush()
  expect(input.step).toBe('any')
  expect(stepReads).toBe(2)
  mode.set('natural')
  explicitValue.set(new Promise<number | 'any' | undefined>(() => {}))
  const readsBeforeInteger = explicitReads
  flush()
  expect(input.step).toBe('1')
  expect(explicitReads).toBe(readsBeforeInteger)
  expect(stepReads).toBe(2)
})

test('格式化与校验函数作为来源数据替换，Controller 改写立即更新显示和有效性', () => {
  const format = vi.fn((text: string) => Number(text).toFixed(2))
  const accept = vi.fn((number: number) => number >= 2)
  const formatSource = createState<(text: string) => string>(() => format)
  const acceptSource = createState<(number: number) => boolean>(() => accept)
  let controller!: NumberInputController
  dispose = render(() => <NumberInput value="2" formatValue={formatSource} acceptValue={acceptSource}
    ref={current => { controller = current }} onInput={() => {}} />, host)
  const input = host.querySelector('input')!
  expect(input.value).toBe('2.00')
  expect(input.validity.valid).toBe(true)
  expect(format.mock.calls.every(([text]) => text === '2')).toBe(true)
  expect(accept.mock.calls.every(([number]) => number === 2)).toBe(true)
  formatSource.set(() => text => Number(text).toFixed(3))
  acceptSource.set(() => number => number > 2)
  flush()
  expect(input.value).toBe('2.000')
  expect(input.validity.customError).toBe(true)
  controller.props('formatValue').set(() => text => Number(text).toFixed(1))
  controller.props('acceptValue').set(() => () => true)
  flush()
  expect(input.value).toBe('2.0')
  expect(input.validity.valid).toBe(true)
})

test('Field 标题聚焦真实数字框，保留小数中间态并用原生有效性决定提交', async () => {
  const value = createState('1')
  const emitted: [string, boolean][] = []
  const committed: string[] = []
  dispose = render(() => (
    <Field label="单价">
      <NumberInput value={value} step={0.01} max={1.02} showSlider={false} required commitOnBlur={false} onInput={(text, valid) => {
        emitted.push([text, valid])
        value.set(text)
      }} onCommit={text => committed.push(text)} />
    </Field>
  ), host)
  const input = host.querySelector('input')!
  const surface = host.querySelector('[data-uikit-number-input]')!

  expect(getComputedStyle(surface).backgroundImage).toBe('none')
  await userEvent.click(surface, { position: { x: 2, y: 2 } })
  expect(document.activeElement).toBe(input)
  expect(input.readOnly).toBe(false)
  input.blur()
  await userEvent.click(host.querySelector('label')!)
  expect(document.activeElement).toBe(input)
  expect(input.type).toBe('number')
  await userEvent.keyboard('{End}.')
  await userEvent.keyboard('00')
  expect(input.value).toBe('1.00')
  expect(emitted.at(-1)).toEqual(['1.00', true])
  await userEvent.keyboard('e')
  expect(input.validity.badInput).toBe(true)
  expect(emitted.at(-1)).toEqual(['', false])
  await userEvent.wheel(input, { direction: 'up' })
  expect(input.validity.badInput).toBe(true)
  expect(emitted.at(-1)).toEqual(['', false])
  await userEvent.keyboard('{Enter}')
  expect(committed).toEqual([])
  await userEvent.keyboard('2')
  expect(input.value).toBe('1.00e2')
  await userEvent.keyboard('{Backspace}{Backspace}{Enter}')
  expect(committed).toEqual(['1'])
  expect(input.value).toBe('1')
  await userEvent.keyboard('{Control>}{a}{/Control}1.02345')
  expect(input.value).toBe('1.02345')
  expect(input.validity.rangeOverflow).toBe(true)
  expect(emitted.at(-1)).toEqual(['1.02345', false])
  await userEvent.keyboard('{Enter}')
  expect(input.value).toBe('1.02345')
  expect(committed).toEqual(['1'])
})

test('来源更新、整数边界与替换校验函数均作用于原生输入', () => {
  const value = createState('2')
  const minimum = createState<number>()
  const mode = createState<'positive' | 'natural' | 'negative' | undefined>('positive')
  const accept = createState(() => (number: number) => number % 2 === 0)
  dispose = render(() => (
    <NumberInput label="批次数量" value={value} min={minimum} mode={mode} acceptValue={val(accept)} onInput={() => {}} />
  ), host)
  const input = host.querySelector('input')!
  expect(input.getAttribute('aria-label')).toBe('批次数量')
  expect(host.querySelector('.NumberInput')!.hasAttribute('aria-label')).toBe(false)
  expect([input.value, input.min, input.step, input.validity.valid]).toEqual(['2', '1', '1', true])

  accept.set(() => number => number >= 4)
  flush()
  expect(input.validity.customError).toBe(true)
  value.set('4')
  minimum.set(2.1)
  flush()
  expect([input.value, input.min, input.validity.valid]).toEqual(['4', '3', true])

  minimum.set(undefined)
  mode.set('negative')
  flush()
  expect([input.getAttribute('min'), input.max, input.validity.rangeOverflow]).toEqual([null, '-1', true])
  mode.set('natural')
  flush()
  expect([input.min, input.getAttribute('max')]).toEqual(['0', null])
})

test('真实外部更新替换编辑草稿，实例 Controller 写入原 State', async () => {
  const value = createState('2')
  const visible = createState(false)
  let controller!: NumberInputController
  dispose = render(() => (
    <NumberInput if={visible} label={undefined} value={value} ref={current => { controller = current }}
      formatValue={text => text === '' ? '' : Number(text).toFixed(2)}
      onInput={() => {}} commitOnBlur={false} />
  ), host)
  expect(host.querySelector('input')).toBeNull()
  visible.set(true)
  flush()
  const input = host.querySelector('input')!
  expect(input.value).toBe('2.00')
  controller.props('label').set('动态名称')
  flush()
  expect(input.getAttribute('aria-label')).toBe('动态名称')
  expect(host.querySelector('.NumberInput')!.hasAttribute('aria-label')).toBe(false)

  await userEvent.click(input)
  expect(input.value).toBe('2')
  await userEvent.keyboard('{End}.50')
  expect(input.value).toBe('2.50')
  value.set('4')
  flush()
  expect(input.value).toBe('4')
  value.set('2')
  flush()
  expect(input.value).toBe('2')

  await userEvent.keyboard('{End}.50')
  controller.props('value').set('8')
  flush()
  expect(input.value).toBe('8')
  expect(val(value)).toBe('8')
  input.blur()
  flush()
  expect(input.value).toBe('8.00')
})

test('真实滚轮仅在聚焦控件内调值，与方向键共享实时修饰步长并保留 Ctrl', async () => {
  const value = createState('2000')
  const step = createState<NumberInputStep>(10)
  const mode = createState<NumberInputMode>()
  const committed: string[] = []
  dispose = render(() => (
    <>
      <NumberInput value={value} step={step} mode={mode} showSlider={false} max={5000}
        inputStep="any" onInput={text => value.set(text)} onCommit={text => committed.push(text)} />
      <button>控件外</button>
    </>
  ), host)
  const input = host.querySelector('input')!
  const surface = host.querySelector<HTMLElement>('[data-uikit-number-input]')!
  const events: { trusted: boolean; prevented: boolean; ctrl: boolean }[] = []
  surface.addEventListener('wheel', event => {
    events.push({ trusted: event.isTrusted, prevented: event.defaultPrevented, ctrl: event.ctrlKey })
  })
  const wheelUp = () => userEvent.wheel(input, { direction: 'up' })
  const wheelDown = () => userEvent.wheel(input, { direction: 'down' })

  await wheelDown()
  expect(input.value).toBe('2000')
  expect(events.at(-1)).toEqual({ trusted: true, prevented: false, ctrl: false })

  input.focus()
  await userEvent.wheel(host.querySelector('button')!, { direction: 'up' })
  expect(input.value).toBe('2000')
  await wheelDown()
  expect(input.value).toBe('1990')
  expect(events.at(-1)).toEqual({ trusted: true, prevented: true, ctrl: false })
  await userEvent.keyboard('{Shift>}')
  await wheelUp()
  await userEvent.keyboard('{/Shift}')
  expect(input.value).toBe('2090')
  await userEvent.keyboard('{Alt>}')
  await wheelUp()
  await userEvent.keyboard('{/Alt}')
  expect(input.value).toBe('2091')
  await userEvent.keyboard('{Control>}')
  await wheelUp()
  await userEvent.keyboard('{/Control}')
  expect(events.at(-1)).toEqual({ trusted: true, prevented: false, ctrl: true })
  expect(input.value).toBe('2091')
  expect(document.activeElement).toBe(input)
  await expect.poll(() => input.readOnly).toBe(false)
  await userEvent.keyboard('{End}{Backspace}')
  expect(input.value).toBe('209')
  await userEvent.keyboard('1')
  expect(input.value).toBe('2091')

  step.set({ default: 100, 'alt+': 500, 'shift+alt+': 10 })
  flush()
  await userEvent.keyboard('{Shift>}{ArrowUp}{/Shift}')
  expect(input.value).toBe('3091')
  step.set({ default: 20, 'alt+': 500, 'shift+alt+': 10 })
  flush()
  await userEvent.keyboard('{Shift>}')
  await wheelUp()
  await userEvent.keyboard('{/Shift}')
  expect(input.value).toBe('3291')
  await userEvent.keyboard('{Alt>}')
  await wheelUp()
  await userEvent.keyboard('{Shift>}')
  await wheelUp()
  await userEvent.keyboard('{/Shift}{/Alt}')
  expect(input.value).toBe('3801')

  mode.set('positive')
  step.set(0.2)
  flush()
  await userEvent.keyboard('{Alt>}')
  await wheelUp()
  await userEvent.keyboard('{/Alt}')
  expect(input.value).toBe('3802')
  expect(committed).toEqual([])
  await userEvent.keyboard('{Enter}')
  expect(committed).toEqual(['3802'])
})

test('框内拖动在预览时保持业务值，松手一次性提交；取消恢复未回写的草稿', async () => {
  const emitted: [string, boolean][] = []
  const committed: string[] = []
  const previews: (string | undefined)[] = []
  const value = createState('-20')
  const maximum = createState(-1)
  const showSlider = createState<boolean>()
  dispose = render(() => (
    <>
      <NumberInput value={value} mode="negative" max={maximum} showSlider={showSlider} sliderMin={-40}
        step={{ default: 1, 'alt+': 5, 'shift+alt+': 2 }}
        onDragPreview={text => previews.push(text)}
        onInput={(text, valid) => emitted.push([text, valid])}
        onCommit={text => committed.push(text)} />
      <button>离开输入</button>
      <div class="NumberInput">旧同名根</div>
    </>
  ), host)
  const input = host.querySelector('input')!
  const surface = host.querySelector<HTMLElement>('[data-uikit-number-input]')!
  const older = host.querySelector('.NumberInput:not([data-uikit-number-input])')!
  expect(getComputedStyle(surface).backgroundImage).toContain('linear-gradient')
  expect(getComputedStyle(older).backgroundImage).toBe('none')
  const frame = surface.getBoundingClientRect()
  const editor = input.getBoundingClientRect()
  expect(editor.left - frame.left).toBeCloseTo(1)
  expect(editor.top - frame.top).toBeCloseTo(1)
  expect(frame.right - editor.right).toBeCloseTo(1)
  expect(frame.bottom - editor.bottom).toBeCloseTo(1)

  await userEvent.click(surface, { position: { x: 90, y: 12 } })
  expect(document.activeElement).toBe(input)
  expect(input.readOnly).toBe(false)
  await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}')
  expect(input.value).toBe('-15')
  expect(emitted).toEqual([['-15', true]])
  expect(val(value)).toBe('-20')
  maximum.set(-2)
  flush()
  expect(input.value).toBe('-15')
  expect(Number.parseFloat(surface.style.getPropertyValue(cssTokenName('number-input-progress')))).toBeCloseTo(13 / 38 * 100)

  const beforeRelease: string[] = []
  surface.addEventListener('pointermove', () => {
    if (input.readOnly) {
      beforeRelease.push(`${val(value)}:${emitted.length}:${committed.length}`)
    }
  })
  const drag = () => userEvent.dragAndDrop(input, input, {
    sourcePosition: { x: 90, y: 12 },
    targetPosition: { x: 114, y: 12 },
  })

  const cancelOnMove = (event: PointerEvent) => {
    if (!input.readOnly) return
    surface.removeEventListener('pointermove', cancelOnMove)
    surface.dispatchEvent(new PointerEvent('pointercancel', { pointerId: event.pointerId }))
  }
  surface.addEventListener('pointermove', cancelOnMove)
  await drag()
  expect(previews.at(-1)).toBeUndefined()
  expect(previews.length).toBeGreaterThan(1)
  expect(input.value).toBe('-15')
  expect(emitted).toEqual([['-15', true]])
  expect(committed).toEqual([])

  await drag()
  expect(previews.at(-1)).toBe('-12')
  expect(beforeRelease).toContain('-20:1:0')
  expect(input.readOnly).toBe(false)
  expect(input.value).toBe('-12')
  expect(emitted).toEqual([['-15', true], ['-12', true]])
  expect(committed).toEqual(['-12'])
  await userEvent.click(host.querySelector('button')!)
  expect(committed).toEqual(['-12'])
  expect(input.value).toBe('-20')

  showSlider.set(false)
  flush()
  expect(getComputedStyle(surface).backgroundImage).toBe('none')
  await userEvent.dragAndDrop(surface, surface, {
    sourcePosition: { x: 2, y: 2 },
    targetPosition: { x: 26, y: 2 },
  })
  expect(emitted).toEqual([['-15', true], ['-12', true]])
  expect(committed).toEqual(['-12'])

  showSlider.set(true)
  flush()
  expect(getComputedStyle(surface).backgroundImage).toContain('linear-gradient')
  showSlider.set(undefined)
  flush()
  expect(getComputedStyle(surface).backgroundImage).toContain('linear-gradient')
})

test('框内拖动按横向普通速度与纵向十倍速度合并调值', async () => {
  await page.viewport(960, 540)
  const value = createState('500')
  dispose = render(() => (
    <NumberInput value={value} sliderMax={1000} onInput={text => value.set(text)} />
  ), host)
  const input = host.querySelector('input')!
  const origin = { x: 80, y: input.getBoundingClientRect().height / 2 }

  for (const { x, y, expected } of [
    { x: 16, y: 0, expected: '502' },
    { x: -16, y: 0, expected: '500' },
    { x: 0, y: -16, expected: '520' },
    { x: 0, y: 16, expected: '500' },
    { x: 16, y: -16, expected: '522' },
  ]) {
    await userEvent.dragAndDrop(input, input, {
      sourcePosition: origin,
      targetPosition: { x: origin.x + x, y: origin.y + y },
    })
    expect(input.value).toBe(expected)
    expect(val(value)).toBe(expected)
  }
})

test('原生箭头与 Alt 选字保持原生行为，输入中的指针仍可调值', async () => {
  await page.viewport(960, 540)
  const value = createState('42')
  const commits: string[] = []
  dispose = render(() => (
    <NumberInput value={value} max={99} inputStep={1} onInput={text => value.set(text)} onCommit={text => commits.push(text)} />
  ), host)
  const input = host.querySelector('input')!
  const rect = input.getBoundingClientRect()
  const computed = getComputedStyle(input)
  const end = rect.width - Number.parseFloat(computed.paddingRight)
  const upper = { x: end - 5, y: rect.height / 2 - 3 }
  const moveLeft = { x: upper.x - 24, y: upper.y }
  const captures: boolean[] = []
  input.addEventListener('gotpointercapture', event => captures.push(input.hasPointerCapture(event.pointerId)))

  await userEvent.click(input, { position: { x: 80, y: rect.height / 2 } })
  expect(document.activeElement).toBe(input)
  expect(input.readOnly).toBe(false)
  expect(getComputedStyle(input).appearance).toBe('auto')
  expect(getComputedStyle(input).outlineStyle).toBe('solid')
  expect(getComputedStyle(input).outlineWidth).toBe('2px')
  expect(getComputedStyle(input).outlineOffset).toBe('2px')
  await userEvent.keyboard('7')
  expect(input.value).toBe('427')
  await userEvent.keyboard('{Backspace}')
  expect(input.value).toBe('42')

  await userEvent.dragAndDrop(input, input, { sourcePosition: upper, targetPosition: moveLeft })
  expect(input.value).toBe('43')
  expect(commits).toEqual([])
  value.set('99')
  flush()
  expect(input.value).toBe('99')
  await userEvent.dragAndDrop(input, input, { sourcePosition: upper, targetPosition: moveLeft })
  expect({ value: input.value, captures }).toEqual({ value: '99', captures: [false, false] })
  expect(commits).toEqual([])

  value.set('42')
  flush()
  const start = Number.parseFloat(computed.paddingLeft) + 1
  await userEvent.keyboard('{Alt>}')
  await userEvent.dragAndDrop(input, input, {
    sourcePosition: { x: start, y: rect.height / 2 },
    targetPosition: { x: start + 30, y: rect.height / 2 },
  })
  await userEvent.keyboard('{/Alt}8')
  expect(input.value).toBe('8')
  expect(commits).toEqual([])
})

test('默认背景可拖动并使用独立滑块边界，结构查看保留实际数值', async () => {
  const value = createState('')
  dispose = render(() => (
    <>
      <NumberInput label="独立展示范围" value={value} min={0} max={10}
        sliderMin={2} sliderMax={6} commitOnBlur={false}
        onInput={text => value.set(text)} />
      <ComponentIdentityMarkerStructureViewTrigger />
    </>
  ), host)
  const input = host.querySelector('input')!
  const surface = host.querySelector<HTMLElement>('[data-uikit-number-input]')!
  const trigger = host.querySelector<HTMLButtonElement>('.ComponentIdentityMarkerStructureViewTrigger')!

  expect(getComputedStyle(surface).backgroundImage).toContain('linear-gradient')
  await userEvent.click(surface, { position: { x: 90, y: 12 } })
  expect(input.value).toBe('')
  expect(val(value)).toBe('')
  await userEvent.dragAndDrop(surface, surface, {
    sourcePosition: { x: 90, y: 12 },
    targetPosition: { x: 175, y: 12 },
  })
  expect([input.value, input.min, input.max, val(value)]).toEqual(['6', '0', '10', '6'])

  value.set('9')
  flush()
  const width = surface.getBoundingClientRect().width
  const visibleColor = getComputedStyle(input).color
  expect(surface.style.getPropertyValue(cssTokenName('number-input-progress'))).toBe('100%')
  expect(input.validity.valid).toBe(true)

  await userEvent.click(trigger)
  await expect.poll(() => getComputedStyle(input).color).toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(input).caretColor).toBe('rgba(0, 0, 0, 0)')
  expect(input.value).toBe('9')
  expect(surface.getBoundingClientRect().width).toBe(width)
  await userEvent.click(trigger)
  await expect.poll(() => getComputedStyle(input).color).toBe(visibleColor)
})
