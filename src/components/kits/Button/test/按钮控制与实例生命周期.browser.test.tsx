/** 验证组件控制与 DOM 引用各自的生命周期，以及整体命令的状态效果。 */
import { flush } from 'solid-js'
import { afterEach, expect, test, vi } from 'vitest'
import { createRef } from '@/capabilities/createRef'
import { createDomRef } from '@/capabilities/createDomRef'
import { createState, render, Show, val, type Val } from '@/foundation'
import { Button } from '../Button'
import type { ButtonController, ButtonProps } from '../Button.prop'
import { AppearanceAndStateExample } from '../examples/appearance-and-state'
import * as buttonStyle from '../Button.style'
import { cssRoot } from '@/style-system'
import { componentBoundaries, getControllers } from '../../../tools/kit'

const { buttonStyleConfig, ...buttonStyleTokens } = buttonStyle

let dispose: (() => void) | undefined

afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
})

test('美元样式同名聚合，显式配置优先并由同一Controller持续控制真实间距', () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  try {
    const host = document.body.appendChild(document.createElement('main'))
    const gap = createState('12px')
    const overrideGap = createState('24px')
    const explicit = createState<Val<ButtonProps['$styleConfig']>>({
      $gap: overrideGap,
    })
    let controller!: ButtonController
    const boundaries = componentBoundaries.size
    dispose = render(
      () => (
        <>
          <Button $gap={gap}>直接属性</Button>
          <Button $styleConfig={{ $gap: gap }}>整组来源</Button>
          <Button
            $gap={gap}
            $styleConfig={explicit}
            ref={next => {
              controller = next
            }}
          >
            显式覆盖
          </Button>
          <Button>默认间距</Button>
        </>
      ),
      host,
    )
    const buttons = [...host.querySelectorAll('button')]
    const defaultGap = getComputedStyle(buttons[3]!).gap
    expect(getComputedStyle(buttons[0]!).gap).toBe('12px')
    expect(getComputedStyle(buttons[1]!).gap).toBe('12px')
    expect(getComputedStyle(buttons[2]!).gap).toBe('24px')
    expect(val(controller.props('$styleConfig'))).toEqual({ $gap: overrideGap })
    expect(Object.hasOwn(controller.props, 'styleConfig')).toBe(false)
    expect(componentBoundaries.size).toBe(boundaries + 4)
    expect(
      buttons[2]!.getAttributeNames().some(key => key.startsWith('$')),
    ).toBe(false)
    gap.set('16px')
    overrideGap.set('28px')
    flush()
    expect(getComputedStyle(buttons[0]!).gap).toBe('16px')
    expect(getComputedStyle(buttons[1]!).gap).toBe('16px')
    expect(getComputedStyle(buttons[2]!).gap).toBe('28px')
    explicit.set({ $gap: undefined })
    flush()
    expect(getComputedStyle(buttons[2]!).gap).toBe(defaultGap)
    explicit.set(undefined)
    flush()
    expect(getComputedStyle(buttons[2]!).gap).toBe('16px')
    controller.props('$styleConfig').set({ $gap: '32px' })
    flush()
    expect(getComputedStyle(buttons[2]!).gap).toBe('32px')
    controller.props('$styleConfig').set(undefined)
    flush()
    expect(getComputedStyle(buttons[2]!).gap).toBe(defaultGap)
    expect([...host.querySelectorAll('button')]).toEqual(buttons)
    expect(buttonStyle.buttonGap.default).not.toBe('32px')
    dispose()
    dispose = undefined
    expect(componentBoundaries.size).toBe(boundaries)
  } finally {
    style.remove()
  }
})

test('本地示例分别使用输入干预和组件能力控制对应实例', () => {
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(() => <AppearanceAndStateExample />, host)
  const findButton = (text: string) =>
    [...host.querySelectorAll('button')].find(
      button => button.textContent?.trim() === text,
    )!
  const target = findButton('输入受控的按钮')
  const managed = findButton('业务状态按钮')

  findButton('通过输入干预加载').click()
  flush()
  expect(target.getAttribute('aria-busy')).toBe('true')
  findButton('结束输入受控按钮组加载').click()
  flush()
  expect(target.getAttribute('aria-busy')).not.toBe('true')
  findButton('通过按钮能力加载').click()
  flush()
  expect(managed.getAttribute('aria-busy')).toBe('true')
  findButton('通过按钮能力结束加载').click()
  flush()
  expect(managed.getAttribute('aria-busy')).not.toBe('true')
})

test('组件自定义状态操作位于顶层，改变状态和界面而不回写同名输入', () => {
  const host = document.body.appendChild(document.createElement('div'))
  let button!: ButtonController
  dispose = render(
    () => (
      <Button
        ref={controller => {
          button = controller
        }}
      >
        保存
      </Button>
    ),
    host,
  )
  const element = host.querySelector('button')!

  expect(val(button.loading)).toBe(false)
  expect(val(button.props!('loading'))).toBeUndefined()
  button.setStatus('loading', true)
  flush()
  expect(val(button.loading)).toBe(true)
  expect(element.getAttribute('aria-busy')).toBe('true')
  expect(element.dataset.status).toBe('loading')
  expect(val(button.props!('loading'))).toBeUndefined()

  button.setStatus('loading', false)
  flush()
  expect(val(button.loading)).toBe(false)
  expect(element.getAttribute('aria-busy')).not.toBe('true')
  expect(element.dataset.status).toBeUndefined()
  expect(val(button.props!('loading'))).toBeUndefined()
})

test('通用输入干预可修改状态和普通内容，组件能力仍按自身规则读取状态', () => {
  const host = document.body.appendChild(document.createElement('div'))
  let button!: ButtonController
  dispose = render(
    () => (
      <Button
        loading={false}
        ref={controller => {
          button = controller
        }}
      >
        保存
      </Button>
    ),
    host,
  )
  const element = host.querySelector('button')!

  button.props!('loading').set(true)
  button.props!('children').set('正在保存')
  flush()
  expect(element.getAttribute('aria-busy')).toBe('true')
  expect(element.textContent).toBe('正在保存')
  expect(val(button.loading)).toBe(true)

  button.props!('loading').set(false)
  button.props!('children').set('保存完成')
  flush()
  expect(element.getAttribute('aria-busy')).not.toBe('true')
  expect(element.textContent).toBe('保存完成')
  expect(val(button.loading)).toBe(false)
})

test('顶层状态操作尊重外部声明，props逃生入口仍可干预并继续响应后续上游变化', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const loading = createState(false)
  let button!: ButtonController
  dispose = render(
    () => (
      <Button
        loading={loading}
        ref={controller => {
          button = controller
        }}
      >
        保存
      </Button>
    ),
    host,
  )
  const element = host.querySelector('button')!

  button.setStatus('loading', true)
  flush()
  expect(val(button.loading)).toBe(false)
  expect(element.getAttribute('aria-busy')).not.toBe('true')

  button.props!('loading').set(true)
  flush()
  expect(val(loading)).toBe(false)
  expect(val(button.loading)).toBe(true)
  expect(element.getAttribute('aria-busy')).toBe('true')

  loading.set(true)
  flush()
  loading.set(false)
  flush()
  expect(val(button.props!('loading'))).toBe(false)
  expect(val(button.loading)).toBe(false)
  expect(element.getAttribute('aria-busy')).not.toBe('true')
})

test('组件引用控制状态，DOM 引用聚焦按钮，整体命令只包含主动接入的实例', () => {
  expect(getControllers(Button).style).toEqual(buttonStyleTokens)
  const host = document.body.appendChild(document.createElement('div'))
  const [button, receiveButton] = createRef<ButtonController>()
  const [buttonElement, receiveButtonElement] =
    createDomRef<HTMLButtonElement>()
  const externallyDisabled = createState(false)
  dispose = render(
    () => (
      <>
        <Button loading={false} disabled={false} ref={receiveButton} domRef={receiveButtonElement}>
          保存
        </Button>
        <Button disabled={externallyDisabled}>外部控制</Button>
      </>
    ),
    host,
  )
  const [first, second] = host.querySelectorAll('button')
  buttonElement.focus?.()
  expect(document.activeElement).toBe(first)
  buttonElement.title = '动作说明'
  expect(first.title).toBe('动作说明')

  button.props!('loading').set(true)
  flush()
  expect(first.getAttribute('aria-busy')).toBe('true')
  expect(second.getAttribute('aria-busy')).not.toBe('true')
  expect(val(button.props!('loading'))).toBe(true)

  const results = getControllers(Button).map(controller => controller.props('disabled').set(true))
  flush()
  expect(Array.from(results)).toHaveLength(1)
  expect(first.disabled).toBe(true)
  expect(second.disabled).toBe(false)
  expect(getControllers(Button).map(controller => val(controller.props('loading')))).toEqual([
    true,
  ])
  expect(
    getControllers(Button).map(controller => val(controller.props('disabled'))).join(','),
  ).toBe('true')
  externallyDisabled.set(true)
  flush()
  getControllers(Button).forEach(controller => controller.props('disabled').set(false))
  flush()
  expect(first.disabled).toBe(false)
  expect(second.disabled).toBe(true)
})

test('显隐保留 DOM 引用与实例，组件销毁才释放，新实例不继承命令', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const visible = createState(true)
  const mounted = createState(true)
  const [button, receiveButton] = createRef<ButtonController>()
  const [buttonElement, receiveButtonElement] =
    createDomRef<HTMLButtonElement>()
  dispose = render(
    () => (
      <Show when={val(mounted)}>
        <Button if={visible} loading={false} disabled={false} class={undefined} ref={receiveButton} domRef={receiveButtonElement}>
          切换
        </Button>
      </Show>
    ),
    host,
  )
  getControllers(Button).forEach(controller => controller.props('loading').set(true))
  flush()
  expect(buttonElement.getAttribute?.('aria-busy')).toBe('true')
  const firstElement = host.querySelector('button')!

  visible.set(false)
  flush()
  expect(buttonElement.isConnected).toBe(false)
  expect(buttonElement.focus).toBeTypeOf('function')
  expect(host.querySelector('button')).toBeNull()
  button.props!('disabled').set(true)
  button.props!('class').set('隐藏期间的类名')
  getControllers(Button).forEach(controller => controller.props('loading').set(false))
  flush()
  expect(getControllers(Button).map(controller => val(controller.props('loading')))).toEqual([
    false,
  ])

  visible.set(true)
  flush()
  expect(host.querySelector('button')).toBe(firstElement)
  expect(buttonElement.getAttribute?.('aria-busy')).not.toBe('true')
  expect(host.querySelector('button')!.disabled).toBe(true)
  expect(
    host.querySelector('button')!.classList.contains('隐藏期间的类名'),
  ).toBe(true)

  mounted.set(false)
  flush()
  expect(button.props).toBeUndefined()
  expect(buttonElement.focus).toBeUndefined()
  expect(getControllers(Button).length).toBe(0)

  getControllers(Button).forEach(controller => controller.props('loading').set(true))
  mounted.set(true)
  flush()
  expect(host.querySelector('button')!.getAttribute('aria-busy')).not.toBe(
    'true',
  )
})

test('隐藏按钮仍在构建时报告原分类冲突，显示后消费同一分组来源', () => {
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const host = document.body.appendChild(document.createElement('div'))
  const [button, receive] = createRef<ButtonController>()
  const visible = createState(false)
  const receiveExplicit = vi.fn()
  dispose = render(
    () => (
      <>
        <Button if={visible} ref={receive} filled outlined>
          动作
        </Button>
        <Button
          if={visible}
          ref={receiveExplicit}
          appearance={undefined}
          filled
          outlined
        >
          显式组
        </Button>
      </>
    ),
    host,
  )
  expect(host.querySelector('button')).toBeNull()
  expect(warning).toHaveBeenCalledTimes(2)
  visible.set(true)
  flush()
  expect(host.querySelector('button')!.dataset.appearance).toBe('filled')
  expect(host.querySelectorAll('button')[1].dataset.appearance).toBe('outlined')
  expect(warning).toHaveBeenCalledTimes(2)
  button.props!('filled').set(false)
  flush()
  expect(host.querySelector('button')!.dataset.appearance).toBe('outlined')
  warning.mockRestore()
})

test('组件ref才启用控制层，单独domRef与undefined组件ref仍是普通按钮', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const receive = vi.fn()
  dispose = render(
    () => (
      <>
        <Button domRef={receive}>普通</Button>
        <Button {...{ ref: undefined }}>未接入</Button>
      </>
    ),
    host,
  )
  expect(receive).toHaveBeenCalledOnce()
  expect(host.querySelectorAll('button')).toHaveLength(2)
  expect(Array.from(getControllers(Button))).toHaveLength(0)
})

test('缺省分类与状态可在运行时指令修改，确定描述词和回调复用原消费链', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const [button, receive] = createRef<ButtonController>()
  const first = vi.fn()
  const next = vi.fn()
  dispose = render(
    () => (
      <Button filled={false} loading={false} disabled={false} ref={receive} onClick={first}>
        动作
      </Button>
    ),
    host,
  )
  const element = host.querySelector('button')!
  expect(element.dataset.appearance).toBe('outlined')
  button.props!('filled').set(true)
  button.props!('loading').set(true)
  button.props!('disabled').set(true)
  button.props!('size').set('large')
  flush()
  expect(element.dataset.appearance).toBe('filled')
  expect(element.dataset.size).toBe('large')
  expect(element.disabled).toBe(true)
  expect(element.getAttribute('aria-busy')).toBe('true')
  button.props!('appearance').set(undefined)
  button.props!('disabled').set(false)
  button.props!('onClick').set(() => next)
  flush()
  expect(element.dataset.appearance).toBe('outlined')
  element.click()
  expect(first).not.toHaveBeenCalled()
  expect(next).toHaveBeenCalledOnce()
})

test('上游状态仍跟随原Source，ref只能由Prop换接并释放接收器', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const external = createState(false)
  const cleanupFirst = vi.fn()
  const cleanupNext = vi.fn()
  const first = vi.fn((_controller: ButtonController) => cleanupFirst)
  const next = vi.fn((_controller: ButtonController) => cleanupNext)
  const receive = createState(() => first)
  let controller!: ButtonController
  const props = {
    disabled: external,
    get ref() {
      return val(receive)
    },
  }
  dispose = render(() => <Button {...props}>动作</Button>, host)
  controller = first.mock.calls[0][0]
  expect('ref' in controller).toBe(false)
  expect(Reflect.get(controller, 'ref')).toBeUndefined()
  controller.props('disabled').set(true)
  flush()
  expect(host.querySelector('button')!.disabled).toBe(true)
  external.set(true)
  flush()
  external.set(false)
  receive.set(() => next)
  flush()
  expect(host.querySelector('button')!.disabled).toBe(false)
  expect(cleanupFirst).toHaveBeenCalledOnce()
  expect(next).toHaveBeenCalledWith(controller)
  dispose()
  dispose = undefined
  expect(cleanupNext).toHaveBeenCalledOnce()
  expect(Array.from(getControllers(Button))).toHaveLength(0)
})

test('初值为空的内容和DOM响应字段通过同一Props链更新', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const [button, receive] = createRef<ButtonController>()
  dispose = render(() => <Button ref={receive} class={undefined} id={undefined} htmlProps={undefined} label={undefined} children={undefined} />, host)
  const element = host.querySelector('button')!
  button.props!('class').set('运行时类名')
  button.props!('id').set('runtime-button')
  button.props!('htmlProps').set({ 'title': '运行时标题', 'data-probe': '完成' })
  button.props!('label').set('运行时动作')
  button.props!('children').set('运行时内容')
  flush()
  expect(element.classList.contains('运行时类名')).toBe(true)
  expect(element.id).toBe('runtime-button')
  expect(element.title).toBe('运行时标题')
  expect(element.dataset.probe).toBe('完成')
  expect(element.getAttribute('aria-label')).toBe('运行时动作')
  expect(element.textContent).toBe('运行时内容')
})
