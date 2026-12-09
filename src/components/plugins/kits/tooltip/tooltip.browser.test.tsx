/** 真实宿主复用、Source更新、实例隔离与附属结构退出。 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { createState, render, Show, val, type JSXElement } from '@/foundation'
import { cssRoot } from '@/style-system'
import { Piv } from '../../../Piv/Piv'
import { tooltip, type TooltipController } from './tooltip'
import { createPopoverPlugins } from '@/components/plugins/kits/Popover/popover'
import type {
  AnchorGap,
  AnchorPosition,
} from '@/components/plugins/kits/Popover/popover'
import { Button } from '@/components/kits/Button/Button'
import { Card } from '@/components/kits/Card/Card'
import '@/css/uikit-root.css'

let dispose: (() => void) | undefined
let host: HTMLElement
let style: HTMLStyleElement
beforeEach(() => {
  style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  host = document.body.appendChild(document.createElement('main'))
  host.style.padding = '180px 40px'
})
afterEach(() => {
  dispose?.()
  host.remove()
  style.remove()
})

test('空Show不创建正文，初空显隐任务完成，恢复时同一正文且模板只构造一次', async () => {
  const visible = createState(false)
  const created = vi.fn()
  const Content = () => { created(); return <span>动态说明</span> }
  let controller!: TooltipController
  const elements = vi.spyOn(document, 'createElement')
  try {
    dispose = render(() => {
      const result = tooltip({ content: <Show when={val(visible)}><Content /></Show> })
      controller = result.controller
      return <Piv as="button" use={result.plugin}>宿主</Piv>
    }, host)
    const trigger = host.querySelector('button')!
    expect(host.querySelector('[role=tooltip]')).toBeNull()
    expect(elements.mock.results.some(result => result.value?.getAttribute('role') === 'tooltip')).toBe(false)
    expect(trigger.hasAttribute('aria-describedby')).toBe(false)
    expect(await controller.showPopover().result).toBeUndefined()
    expect(await controller.hidePopover().result).toBeUndefined()
    expect(created).not.toHaveBeenCalled()
    visible.set(true)
    await expect.poll(() => host.querySelector('[role=tooltip]')?.textContent).toBe('动态说明')
    const body = host.querySelector<HTMLElement>('[role=tooltip]')!
    expect(created).toHaveBeenCalledTimes(1)
    expect(trigger.getAttribute('aria-describedby')).toBe(body.id)
    expect(await controller.showPopover().isSuccess).toBe(true)
    visible.set(false)
    await expect.poll(() => host.querySelector('[role=tooltip]')).toBeNull()
    await expect.poll(controller.isOpen.accessor).toBe(false)
    expect(trigger.hasAttribute('aria-describedby')).toBe(false)
    visible.set(true)
    await expect.poll(() => host.querySelector('[role=tooltip]')).toBe(body)
    expect(created).toHaveBeenCalledTimes(2)
    expect(await controller.showPopover().isSuccess).toBe(true)
    expect(body.matches(':popover-open')).toBe(true)
  } finally { elements.mockRestore() }
})

test('空数组及非渲染值不产生提示，数字零与无文字SVG仍是有效内容', async () => {
  const content = createState<JSXElement>([undefined, null, false, true, '', [[], false]])
  dispose = render(() => <Piv as="button" use={tooltip({ content })}>宿主</Piv>, host)
  const trigger = host.querySelector('button')!
  expect(host.querySelector('[role=tooltip]')).toBeNull()
  expect(trigger.hasAttribute('aria-describedby')).toBe(false)
  content.set([null, [false, 0]])
  await expect.poll(() => host.querySelector('[role=tooltip]')?.textContent).toBe('0')
  const body = host.querySelector('[role=tooltip]')!
  content.set([])
  await expect.poll(() => host.querySelector('[role=tooltip]')).toBeNull()
  content.set(<svg aria-label="图标"><path d="M0 0h1v1" /></svg>)
  await expect.poll(() => host.querySelector('[role=tooltip] svg')).not.toBeNull()
  expect(host.querySelector('[role=tooltip]')).toBe(body)
  expect(trigger.getAttribute('aria-describedby')).toBe(body.id)
})

test('非Label宿主保留id与自有描述，模板动态更新且实例互不影响', async () => {
  const value = createState(1)
  let first!: TooltipController
  let second!: TooltipController
  dispose = render(() => {
    const { plugin: letFirstTooltip, controller: firstTooltipController } = tooltip({
      content: <Piv as="strong">当前{val(value)}</Piv>,
    })
    const { plugin: letSecondTooltip, controller: secondTooltipController } = tooltip({
      content: '第二个宿主',
    })
    first = firstTooltipController
    second = secondTooltipController
    return (
      <>
        <Piv
          as="span"
          id="own-id"
          use={letFirstTooltip}
          htmlProps={{
            'tabIndex': 0,
            'aria-describedby': 'existing-description',
          }}
        >
          任意宿主
        </Piv>
        <Piv as="span" id="another" use={letSecondTooltip} htmlProps={{ tabIndex: 0 }}>
          另一个
        </Piv>
      </>
    )
  }, host)
  const trigger = host.querySelector<HTMLElement>('#own-id')!
  expect(trigger.getAttribute('aria-describedby')).toBe('existing-description')
  await userEvent.hover(trigger)
  await expect.poll(first.isOpen.accessor).toBe(true)
  expect(val(second.isOpen)).toBe(false)
  const surface = host.querySelector<HTMLElement>(':popover-open')!
  expect(getComputedStyle(surface).margin).toBe('4px')
  expect(surface.querySelector('strong')?.textContent).toBe('当前1')
  value.set(2)
  await expect
    .poll(() => surface.querySelector('strong')?.textContent)
    .toBe('当前2')
  expect(host.querySelector(':popover-open')).toBe(surface)
  trigger.focus()
  await userEvent.keyboard('{Escape}')
  await expect.poll(() => surface.matches(':popover-open')).toBe(false)
  expect(document.activeElement).toBe(trigger)
})

test('内容清空移除浮层并关闭状态，卸载释放附属结构和延迟关闭', async () => {
  const content = createState<JSXElement>('初始说明')
  let controller!: TooltipController
  dispose = render(() => {
    const { plugin: letTooltip, controller: tooltipController } = tooltip({ content })
    controller = tooltipController
    return (
      <Piv as="button" use={letTooltip}>
        宿主
      </Piv>
    )
  }, host)
  await userEvent.hover(host.querySelector('button')!)
  await expect.poll(controller.isOpen.accessor).toBe(true)
  const originalBody = host.querySelector<HTMLElement>('[role="tooltip"]')!
  content.set(undefined)
  await expect.poll(() => host.querySelector('[role="tooltip"]')).toBeNull()
  await expect.poll(controller.isOpen.accessor).toBe(false)
  content.set('再次出现')
  await expect
    .poll(() => host.querySelector('[role="tooltip"]')?.textContent)
    .toBe('再次出现')
  expect(host.querySelector('[role="tooltip"]')).toBe(originalBody)
  controller.showPopover()
  await expect.poll(() => originalBody.matches(':popover-open')).toBe(true)
  await userEvent.hover(host)
  dispose?.()
  dispose = undefined
  await new Promise(resolve => setTimeout(resolve, 180))
  expect(host.querySelector('[role="tooltip"]')).toBeNull()
})

test('内容getter替换来源后继续跟随新来源并控制浮层显隐', async () => {
  const first = createState<JSXElement>('旧说明')
  const second = createState<JSXElement>('新说明')
  const useSecond = createState(false)
  let controller!: TooltipController
  dispose = render(() => {
    const { plugin: letTooltip, controller: tooltipController } = tooltip({ get content() { return val(useSecond) ? second : first } })
    controller = tooltipController
    return <Piv as="button" use={letTooltip}>宿主</Piv>
  }, host)
  await userEvent.hover(host.querySelector('button')!)
  await expect.poll(controller.isOpen.accessor).toBe(true)
  useSecond.set(true)
  await expect.poll(() => host.querySelector('[role="tooltip"]')?.textContent).toBe('新说明')
  first.set(undefined)
  await expect.poll(() => host.querySelector('[role="tooltip"]')?.textContent).toBe('新说明')
  second.set(undefined)
  await expect.poll(() => host.querySelector('[role="tooltip"]')).toBeNull()
  await expect.poll(controller.isOpen.accessor).toBe(false)
  second.set('恢复说明')
  await expect.poll(() => host.querySelector('[role="tooltip"]')?.textContent).toBe('恢复说明')
})

test('零内容在边缘翻面，程序关闭保留焦点且新显示取消旧关闭计时', async () => {
  let controller!: TooltipController
  dispose = render(() => {
    const { plugin: letTooltip, controller: tooltipController } = tooltip({ content: 0 })
    controller = tooltipController
    return (
      <Piv
        as="button"
        use={letTooltip}
        style={{ position: 'fixed', top: '8px', left: '200px' }}
      >
        零值说明
      </Piv>
    )
  }, host)
  const trigger = host.querySelector('button')!
  await expect.poll(() => host.querySelector('[role="tooltip"]')).not.toBeNull()
  trigger.focus()
  await expect
    .poll(() => host.querySelector(':popover-open')?.textContent)
    .toBe('0')
  const surface = host.querySelector<HTMLElement>('[role="tooltip"]')!
  await expect
    .poll(
      () =>
        surface.getBoundingClientRect().top >
        trigger.getBoundingClientRect().bottom,
    )
    .toBe(true)
  controller.hidePopover()
  await expect.poll(() => surface.matches(':popover-open')).toBe(false)
  expect(document.activeElement).toBe(trigger)
  trigger.blur()
  await userEvent.hover(trigger)
  await userEvent.unhover(trigger)
  controller.showPopover()
  await new Promise(resolve => setTimeout(resolve, 180))
  expect(surface.matches(':popover-open')).toBe(true)
})

test('提示局部材料不改变按钮Popover，原触发与关闭仍可操作', async () => {
  dispose = render(() => {
    const {
      plugins: { trigger: popoverTrigger, body: popoverBody },
    } = createPopoverPlugins({})
    return (
      <>
        <Button use={popoverTrigger} htmlProps={{ 'data-purpose': '补充' }}>
          打开补充内容
        </Button>
        <Card use={popoverBody}>
          <h2>标题</h2>原浮层正文
        </Card>
        <Piv as="button" use={tooltip({ content: '简短提示' })}>
          提示目标
        </Piv>
      </>
    )
  }, host)
  const trigger = [...host.querySelectorAll<HTMLButtonElement>('button')].find(
    button => button.textContent === '打开补充内容',
  )!
  const original = host.querySelector<HTMLElement>(
    '[data-plugin~=popover-body]',
  )!
  await expect.poll(() => trigger.popoverTargetElement).toBe(original)
  expect(trigger.getAttribute('data-purpose')).toBe('补充')
  expect(trigger.disabled).toBe(false)
  await userEvent.click(trigger)
  await expect.poll(() => original.matches(':popover-open')).toBe(true)
  expect(trigger.getAttribute('aria-expanded')).toBe('true')
  expect(original.textContent).toBe('标题原浮层正文')
  await userEvent.hover(
    [...host.querySelectorAll<HTMLElement>('button')].find(
      button => button.textContent === '提示目标',
    )!,
  )
  const hint = host.querySelector<HTMLElement>('[role="tooltip"]')!
  await expect.poll(() => hint.matches(':popover-open')).toBe(true)
  expect(getComputedStyle(hint).backgroundColor).toBe('rgb(30, 41, 59)')
  await userEvent.click(trigger)
  await expect.poll(() => original.matches(':popover-open')).toBe(false)
})

test('横向浮层在右边缘翻到左侧', async () => {
  dispose = render(() => {
    const {
      plugins: { trigger: popoverTrigger, body: popoverBody },
    } = createPopoverPlugins({ body: { $anchorPosition: 'right' } })
    return (
      <>
        <Button
          use={popoverTrigger}
          style={{ position: 'fixed', right: '8px', top: '180px' }}
        >
          边缘目标
        </Button>
        <Card use={popoverBody}>横向补充说明</Card>
      </>
    )
  }, host)
  const trigger = host.querySelector<HTMLButtonElement>('button')!
  await userEvent.click(trigger)
  const surface = host.querySelector<HTMLElement>(
    '[data-plugin~=popover-body]',
  )!
  await expect
    .poll(
      () =>
        surface.getBoundingClientRect().right <
        trigger.getBoundingClientRect().left,
    )
    .toBe(true)
})

test('滚动时提示正文与背景随同一浮层跟随锚点', async () => {
  dispose = render(
    () => (
      <div data-scroller style={{ height: '180px', overflow: 'auto' }}>
        <div style={{ height: '600px', padding: '100px 20px' }}>
          <Piv
            as="button"
            use={tooltip({ content: <strong>完整提示正文</strong> })}
          >
            目标
          </Piv>
        </div>
      </div>
    ),
    host,
  )
  const scroller = host.querySelector<HTMLElement>('[data-scroller]')!
  const trigger = host.querySelector<HTMLButtonElement>('button')!
  await userEvent.hover(trigger)
  const body = host.querySelector<HTMLElement>('[role="tooltip"]')!
  await expect.poll(() => body.matches(':popover-open')).toBe(true)
  const content = body.querySelector('strong')!
  const before = body.getBoundingClientRect().top
  const contentOffset = content.getBoundingClientRect().top - before
  expect(getComputedStyle(body).backgroundColor).toBe('rgb(30, 41, 59)')
  scroller.scrollTop = 40
  await expect
    .poll(() => body.getBoundingClientRect().top)
    .toBeLessThan(before - 30)
  expect(
    content.getBoundingClientRect().top - body.getBoundingClientRect().top,
  ).toBeCloseTo(contentOffset, 0)
})

test('提示按钮不接入原生点击切换，也不把焦点移入提示正文', async () => {
  dispose = render(
    () => (
      <Button use={tooltip({ content: <a href="#details">补充说明</a> })}>
        查看
      </Button>
    ),
    host,
  )
  const trigger = host.querySelector<HTMLButtonElement>('button')!
  await expect.poll(() => host.querySelector('[role="tooltip"]')).not.toBeNull()
  const body = host.querySelector<HTMLElement>('[role="tooltip"]')!
  expect(trigger.popoverTargetElement).toBeNull()
  expect(trigger.hasAttribute('popovertargetaction')).toBe(false)
  expect(trigger.hasAttribute('aria-haspopup')).toBe(false)
  expect(trigger.hasAttribute('aria-expanded')).toBe(false)
  trigger.focus()
  await expect.poll(() => body.matches(':popover-open')).toBe(true)
  expect(document.activeElement).toBe(trigger)
  expect(body.querySelector('[autofocus]')).toBeNull()
  await userEvent.click(trigger)
  await expect.poll(() => body.matches(':popover-open')).toBe(true)
})

test('提示跟随定位来源替换，当前值为空时回到 top 与 md 默认值', async () => {
  const position = createState<AnchorPosition | undefined>(undefined)
  const gap = createState<AnchorGap | undefined>(undefined)
  /** 将正在显示的提示切换到另一份定位来源。 */
  const replacement = createState(false)
  const nextPosition = createState<AnchorPosition | undefined>('bottom')
  const nextGap = createState<AnchorGap | undefined>('sm')
  dispose = render(() => {
    /** 始终使用同一份插件，换源不能靠重新挂载生效。 */
    const { plugin: letTooltip } = tooltip({
      content: '说明',
      get $anchorPosition() { return val(replacement) ? nextPosition : position },
      get $anchorGap() { return val(replacement) ? nextGap : gap },
    })
    return <Button use={letTooltip}>目标</Button>
  }, host)
  await userEvent.hover(host.querySelector('button')!)
  const body = host.querySelector<HTMLElement>('[role="tooltip"]')!
  await expect.poll(() => body.matches(':popover-open')).toBe(true)
  expect(getComputedStyle(body).positionArea).toBe('top')
  expect(getComputedStyle(body).margin).toBe('4px')
  position.set('right')
  gap.set('lg')
  await expect.poll(() => getComputedStyle(body).positionArea).toBe('right')
  await expect.poll(() => getComputedStyle(body).margin).toBe('8px')
  replacement.set(true)
  await expect.poll(() => getComputedStyle(body).positionArea).toBe('bottom')
  await expect.poll(() => getComputedStyle(body).margin).toBe('2px')
  nextPosition.set(undefined)
  nextGap.set(undefined)
  await expect.poll(() => getComputedStyle(body).positionArea).toBe('top')
  await expect.poll(() => getComputedStyle(body).margin).toBe('4px')
})

for (const stop of ['清空内容', '取消请求'] as const) {
  test(`正文等待挂载期间${stop}，重新挂载后只有新请求会打开提示`, async () => {
    host.remove()
    const content = createState('原提示')
    let controller!: TooltipController
    dispose = render(() => {
      const { plugin: letTooltip, controller: tooltipController } = tooltip({ content })
      controller = tooltipController
      return (
        <Piv as="button" use={letTooltip}>
          宿主
        </Piv>
      )
    }, host)
    await expect
      .poll(() => host.querySelector('[role="tooltip"]'))
      .not.toBeNull()
    const body = host.querySelector<HTMLElement>('[role="tooltip"]')!
    const shown = vi.spyOn(body, 'showPopover')
    const checked = vi.spyOn(body, 'isConnected', 'get')
    const request = controller.showPopover()
    const success = Promise.resolve(request.isSuccess)
    await expect.poll(() => checked.mock.calls.length).toBeGreaterThan(0)
    expect(request.closed).toBe(false)
    if (stop === '清空内容') {
      const repeated = controller.showPopover()
      content.set('')
      await expect(request.result).resolves.toBeUndefined()
      expect(await repeated.isSuccess).toBe(false)
      expect(host.querySelector('[role="tooltip"]')).toBeNull()
      content.set('恢复提示')
      await expect.poll(() => host.querySelector('[role="tooltip"]')).toBe(body)
    } else {
      const reason = new DOMException('取消提示', 'AbortError')
      request.cancel(reason)
      await expect(request.result).rejects.toBe(reason)
    }
    expect(await success).toBe(false)
    document.body.append(host)
    expect(await controller.showPopover().isSuccess).toBe(true)
    expect(shown).toHaveBeenCalledTimes(1)
    expect(body.matches(':popover-open')).toBe(true)
  })
}

test('提示的显示关闭保留 Task 等待与取消，空内容不显示', async () => {
  const content = createState<JSXElement>('说明')
  let controller!: TooltipController
  dispose = render(() => {
    const { plugin: letTooltip, controller: tooltipController } = tooltip({ content })
    controller = tooltipController
    return (
      <Piv as="button" use={letTooltip}>
        宿主
      </Piv>
    )
  }, host)
  await expect.poll(() => host.querySelector('[role="tooltip"]')).not.toBeNull()
  const body = host.querySelector<HTMLElement>('[role="tooltip"]')!
  const canceled = controller.showPopover.lazyExec()
  canceled.cancel()
  const rejected = canceled.result.catch(error => error)
  expect((await rejected).name).toBe('AbortError')
  expect(await canceled.isSuccess).toBe(false)
  expect(body.matches(':popover-open')).toBe(false)

  body.addEventListener('beforetoggle', event => event.preventDefault(), {
    once: true,
  })
  const blocked = controller.showPopover()
  expect(await blocked.result).toBeUndefined()
  expect(await blocked.isSuccess).toBe(false)
  expect(body.matches(':popover-open')).toBe(false)
  expect(await controller.showPopover().isSuccess).toBe(true)
  expect(body.matches(':popover-open')).toBe(true)
  expect(await controller.hidePopover().isSuccess).toBe(true)
  expect(body.matches(':popover-open')).toBe(false)
  content.set('')
  await expect.poll(() => host.querySelector('[role="tooltip"]')).toBeNull()
  const skipped = controller.showPopover()
  expect(await skipped.result).toBeUndefined()
  expect(await skipped.isSuccess).toBe(false)
  expect(body.matches(':popover-open')).toBe(false)
})
