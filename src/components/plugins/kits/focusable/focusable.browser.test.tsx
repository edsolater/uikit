/** 焦点任务与原生事件时序必须可被输入和容器能力共同复用。 */
import { afterEach, beforeEach, expect, expectTypeOf, test } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'
import type { CDPSession } from '@vitest/browser-playwright'
import { render, val } from '@/foundation'
import { cssRoot } from '@/style-system'
import '@/css/uikit-root.css'
import { Piv } from '../../../Piv/Piv'
import { focusable, type FocusableController, type FocusableOptions } from './focusable'
import { clickable, type ClickableOptions } from '../clickable/clickable'
import { typeable, type TypeableOptions } from '../typeable/typeable'
import { Button } from '../../../kits/Button/Button'
import { configPlugin } from '../../tools/configPlugin'
import { Card } from '../../../kits/Card/Card'

let dispose: (() => void) | undefined
beforeEach(() => { cssRoot.mount({ createHost: true }) })
afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
  document.getElementById('css-root')?.remove()
})

test('$headless 是三入口自己的普通布尔配置，不接受 Source 或 State，也不保留旧名', () => {
  expectTypeOf<FocusableOptions['$headless']>().toEqualTypeOf<boolean | undefined>()
  expectTypeOf<ClickableOptions['$headless']>().toEqualTypeOf<boolean | undefined>()
  expectTypeOf<TypeableOptions<HTMLInputElement>['$headless']>().toEqualTypeOf<boolean | undefined>()
  expectTypeOf<'headless'>().not.toExtend<keyof FocusableOptions>()
  expectTypeOf<'headless'>().not.toExtend<keyof ClickableOptions>()
  expectTypeOf<'headless'>().not.toExtend<keyof TypeableOptions<HTMLInputElement>>()
})

test.each([undefined, false, true])('三入口独立选择外观，默认与 false 一致，$headless：%s', async $headless => {
  const host = document.body.appendChild(document.createElement('div'))
  const controllers: FocusableController[] = []
  const userStyle = { outline: '3px dotted rgb(80, 20, 120)', 'box-shadow': 'rgb(10, 30, 60) 1px 2px 4px' }
  dispose = render(() => {
    const options = $headless === undefined ? undefined : { $headless }
    const results_ = [configPlugin(focusable, options), configPlugin(clickable, options), configPlugin(typeable, options)]
    controllers.push(...results_.map(result => result.controller))
    return <>
      <Piv as="input" use={results_[0].plugin} style={$headless ? userStyle : undefined} />
      <Piv use={results_[1].plugin} style={$headless ? userStyle : undefined}>点击目标</Piv>
      <Piv as="input" use={results_[2].plugin} style={$headless ? userStyle : undefined} />
    </>
  }, host)
  const elements = [...host.children] as HTMLElement[]
  expect(elements).toHaveLength(3)
  for (const [index, element] of elements.entries()) {
    expect(element.getAttribute('data-focusable-appearance')).toBe($headless ? null : ['self', 'within', 'self'][index])
    const outline = getComputedStyle(element).outline
    const shadow = getComputedStyle(element).boxShadow
    await userEvent.tab()
    expect(document.activeElement).toBe(element)
    expect(val(controllers[index].focused)).toBe(true)
    if ($headless) {
      expect(getComputedStyle(element).outline).toBe(outline)
      expect(getComputedStyle(element).outlineStyle).toBe('dotted')
      expect(getComputedStyle(element).boxShadow).toBe(shadow)
    } else {
      expect(getComputedStyle(element).outlineStyle).toBe('solid')
      expect(getComputedStyle(element).outlineWidth).toBe('2px')
    }
    element.blur()
    expect(val(controllers[index].focused)).toBe(false)
  }
})

test('鼠标聚焦按钮或可点击卡片不画导航轮廓，Tab 到同一节点才提示', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(() => <>
    <Piv as="button" use={focusable()}>普通操作</Piv>
    <Card use={clickable()}>可点击卡片</Card>
    <Piv as="button">导航中转</Piv>
  </>, host)
  const targets = [host.querySelector('button')!, host.querySelector<HTMLElement>('.Card')!]
  for (const target of targets) {
    await userEvent.click(target)
    expect(document.activeElement).toBe(target)
    expect(target.matches(':focus-visible')).toBe(false)
    expect(getComputedStyle(target).outlineStyle).toBe('none')
    await userEvent.tab()
    await userEvent.tab({ shift: true })
    expect(document.activeElement).toBe(target)
    expect(target.matches(':focus-visible')).toBe(true)
    expect(getComputedStyle(target).outlineStyle).toBe('solid')
  }
})

test('容器只提示内部可见焦点，鼠标编辑文本仍按浏览器判定反馈', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(() => <>
    <Piv use={focusable({ includeChildren: true })} class="button-group"><Piv as="button">内部操作</Piv></Piv>
    <Piv as="button">导航中转</Piv>
    <Piv use={focusable({ includeChildren: true })} class="text-group"><Piv as="input" /></Piv>
  </>, host)
  const group = host.querySelector<HTMLElement>('.button-group')!
  const button = group.querySelector('button')!
  await userEvent.click(button)
  expect(document.activeElement).toBe(button)
  expect(group.matches(':focus-within')).toBe(true)
  expect(button.matches(':focus-visible')).toBe(false)
  expect(getComputedStyle(group).outlineStyle).toBe('none')
  await userEvent.tab()
  await userEvent.tab({ shift: true })
  expect(document.activeElement).toBe(button)
  expect(button.matches(':focus-visible')).toBe(true)
  expect(group.matches(':focus-visible')).toBe(false)
  expect(getComputedStyle(group).outlineStyle).toBe('solid')
  expect(getComputedStyle(group).outlineOffset).toBe('2px')
  const input = host.querySelector('input')!
  await userEvent.click(input)
  expect(document.activeElement).toBe(input)
  expect(input.matches(':focus-visible')).toBe(true)
  expect(getComputedStyle(host.querySelector('.text-group')!).outlineStyle).toBe('solid')
})

test('三个外层的 $headless 在构建时固定，不因后来改写配置而改变', () => {
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(() => {
    const options = { $headless: true }
    const first_ = configPlugin(focusable, options)
    const second_ = configPlugin(clickable, options)
    const third_ = configPlugin(typeable, options)
    options.$headless = false
    return <><Piv as="input" use={first_.plugin} /><Piv use={second_.plugin} /><Piv as="input" use={third_.plugin} /></>
  }, host)
  expect(host.querySelector('[data-focusable-appearance]')).toBeNull()
})

test.each([false, true])('等待挂载的焦点任务与原生失焦保留通知时序，headless：%s', async headless => {
  const host = document.body.appendChild(document.createElement('div'))
  let controller!: FocusableController
  const notifications: string[] = []
  let pending!: ReturnType<FocusableController['focus']>
  dispose = render(() => {
    const { plugin: focusable_, controller: focusController } = configPlugin(focusable, {
      $headless: headless,
      onFocus: () => notifications.push(`聚焦:${val(controller.focused)}`),
      onBlur: () => notifications.push(`失焦:${val(controller.focused)}`),
    })
    controller = focusController
    pending = controller.focus()
    return <Piv as="input" use={focusable_} />
  }, host)
  const input = host.querySelector('input')!
  expect(await pending.result).toBe(true)
  expect(document.activeElement).toBe(input)
  expect(notifications).toEqual(['聚焦:true'])

  input.blur()
  expect(notifications).toEqual(['聚焦:true', '失焦:true'])
  expect(val(controller.focused)).toBe(false)

  await controller.focus().result
  expect(await controller.blur().result).toBe(true)
  expect(notifications.slice(-2)).toEqual(['聚焦:true', '失焦:false'])
  expect(document.activeElement).not.toBe(input)
})

test('默认可见焦点有轮廓，headless 保留用户设计与浏览器原有焦点提示', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(() => <>
    <Piv as="input" use={focusable()} style={{ 'box-shadow': 'rgb(20, 40, 60) 1px 2px 3px' }} />
    <Piv as="input" use={focusable({ $headless: true })}
      style={{ outline: '3px dotted rgb(90, 20, 150)', 'box-shadow': 'rgb(30, 50, 70) 2px 3px 4px' }} />
    <Piv as="input" use={focusable({ $headless: true })} />
    <Piv as="input" />
  </>, host)
  const [defaultInput, customHeadless, nativeHeadless, nativeInput] = host.querySelectorAll('input')
  const shadow = getComputedStyle(defaultInput).boxShadow
  const customOutline = getComputedStyle(customHeadless).outline
  const customShadow = getComputedStyle(customHeadless).boxShadow
  expect(shadow).not.toBe('none')
  expect(customShadow).not.toBe('none')
  const bounds = defaultInput.getBoundingClientRect()
  expect(getComputedStyle(defaultInput).outlineStyle).toBe('none')
  await userEvent.tab()
  expect(document.activeElement).toBe(defaultInput)
  expect(getComputedStyle(defaultInput).outlineStyle).toBe('solid')
  expect(getComputedStyle(defaultInput).outlineColor).not.toBe('rgba(0, 0, 0, 0)')
  expect(getComputedStyle(defaultInput).outlineWidth).toBe('2px')
  expect(getComputedStyle(defaultInput).outlineOffset).toBe('2px')
  expect(getComputedStyle(defaultInput).boxShadow).toBe(shadow)
  expect(defaultInput.getBoundingClientRect().width).toBe(bounds.width)
  await userEvent.tab()
  expect(document.activeElement).toBe(customHeadless)
  expect(customHeadless.hasAttribute('data-focusable-appearance')).toBe(false)
  expect(getComputedStyle(customHeadless).outline).toBe(customOutline)
  expect(getComputedStyle(customHeadless).boxShadow).toBe(customShadow)
  nativeInput.focus()
  const nativeOutline = getComputedStyle(nativeInput).outline
  nativeHeadless.focus()
  expect(getComputedStyle(nativeHeadless).outline).toBe(nativeOutline)
})

test('初始状态与失败焦点任务不会制造聚焦外观', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  let controller!: FocusableController
  dispose = render(() => {
    const result_ = configPlugin(focusable, { initialFocused: true })
    controller = result_.controller
    return <Piv use={result_.plugin}>非原生焦点节点</Piv>
  }, host)
  const element = host.firstElementChild as HTMLElement
  expect(val(controller.focused)).toBe(true)
  expect(element.matches(':focus')).toBe(false)
  expect(getComputedStyle(element).outlineStyle).toBe('none')
  expect(await controller.focus().result).toBe(false)
  expect(element.matches(':focus')).toBe(false)
  expect(getComputedStyle(element).outlineStyle).toBe('none')
})

test.each([false, true])('真实 Tab 焦点按自身与容器范围反馈，强制颜色：%s', async forced => {
  const session = (await cdp()) as CDPSession
  const host = document.body.appendChild(document.createElement('div'))
  try {
    await session.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'forced-colors', value: forced ? 'active' : 'none' }],
    })
    expect(matchMedia('(forced-colors: active)').matches).toBe(forced)
    dispose = render(() => <>
      <Piv use={focusable()} htmlProps={{ 'data-testid': 'self' }}><Piv as="input" /></Piv>
      <Piv use={focusable({ includeChildren: true })} htmlProps={{ 'data-testid': 'within' }}><Piv as="input" /></Piv>
      <Piv as="input" use={focusable({ $headless: true })} style={{ outline: '3px dotted currentColor' }} />
      <Piv style={{ outline: '2px solid Highlight' }} htmlProps={{ 'data-testid': 'system-color' }} />
    </>, host)
    const self = host.querySelector<HTMLElement>('[data-testid="self"]')!
    const within = host.querySelector<HTMLElement>('[data-testid="within"]')!
    const inputs = host.querySelectorAll('input')
    await userEvent.tab()
    expect(document.activeElement).toBe(inputs[0])
    expect(getComputedStyle(self).outlineStyle).toBe('none')
    await userEvent.tab()
    expect(document.activeElement).toBe(inputs[1])
    expect(within.matches(':focus')).toBe(false)
    expect(within.matches(':focus-within')).toBe(true)
    expect(getComputedStyle(within).outlineStyle).toBe('solid')
    expect(getComputedStyle(within).outlineWidth).toBe('2px')
    expect(getComputedStyle(within).outlineOffset).toBe('2px')
    if (forced) {
      expect(getComputedStyle(within).outlineColor).toBe(
        getComputedStyle(host.querySelector('[data-testid="system-color"]')!).outlineColor,
      )
    }
    await userEvent.tab()
    expect(document.activeElement).toBe(inputs[2])
    expect(getComputedStyle(inputs[2]).outlineStyle).toBe('dotted')
    expect(getComputedStyle(inputs[2]).outlineWidth).toBe('3px')
    expect(getComputedStyle(within).outlineStyle).toBe('none')
  } finally {
    await session.send('Emulation.setEmulatedMedia', { features: [] })
  }
})

test('clickable 与 typeable 继承默认提示，Button 保留自身层级和宿主阴影', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(() => <>
    <Piv use={clickable()}>可点击节点</Piv>
    <Piv as="input" use={typeable()} />
    <Button style={{ outline: '4px dashed rgb(30, 90, 50)', 'box-shadow': 'rgb(10, 30, 70) 1px 2px 4px' }}>组件按钮</Button>
  </>, host)
  const clickableElement = host.querySelector<HTMLElement>('[data-plugin~="clickable"]')!
  const input = host.querySelector('input')!
  const button = host.querySelector('button')!
  const buttonOutline = getComputedStyle(button).outline
  const buttonShadow = getComputedStyle(button).boxShadow
  expect(buttonShadow).not.toBe('none')
  await userEvent.tab()
  expect(document.activeElement).toBe(clickableElement)
  expect(getComputedStyle(clickableElement).outlineStyle).toBe('solid')
  await userEvent.tab()
  expect(document.activeElement).toBe(input)
  expect(input.getAttribute('data-focusable-appearance')).toBe('self')
  expect(getComputedStyle(input).outlineStyle).toBe('solid')
  await userEvent.tab()
  expect(document.activeElement).toBe(button)
  expect(getComputedStyle(button).outline).toBe(buttonOutline)
  expect(getComputedStyle(button).boxShadow).toBe(buttonShadow)
})

test('后代焦点只进入显式选择容器语义的实例', () => {
  let container!: FocusableController
  let self!: FocusableController
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(() => {
    const { plugin: withinFocusable_, controller: withinController } = configPlugin(focusable, { includeChildren: true })
    const { plugin: ownFocusable_, controller: ownController } = configPlugin(focusable)
    container = withinController
    self = ownController
    return <><Piv use={withinFocusable_}><Piv as="input" /></Piv><Piv use={ownFocusable_}><Piv as="input" /></Piv></>
  }, host)
  const [first, second] = host.querySelectorAll('input')
  first.focus()
  expect(val(container.focused)).toBe(true)
  expect(val(self.focused)).toBe(false)
  second.focus()
  expect(val(container.focused)).toBe(false)
  expect(val(self.focused)).toBe(false)
})
