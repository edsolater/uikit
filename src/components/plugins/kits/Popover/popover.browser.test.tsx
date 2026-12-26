/**
 * 验证成对 Popover 的原生交互与定位。
 *
 * 使用真实 Button 和 Card 检查组合隔离、滚动及外观归属。
 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { TaskResult } from '@edsolater/fnkit'
import { createRoot, createState, flush, render, source, val } from '@/foundation'
import { Button } from '@/components/kits/Button/Button'
import { Card } from '@/components/kits/Card/Card'
import { cssRoot, rules, isPopoverFlipped } from '@/style-system'
import { createDomRef } from '@/capabilities/createDomRef'
import { popover } from './index'
import { configPlugin } from '../../tools/configPlugin'
import type {
  AnchorGap,
  AnchorPosition,
  PopoverBodyOptions,
  PopoverTransition,
} from './index'

let dispose: (() => void) | undefined
beforeEach(() => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
})
afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
  document.head.querySelector('#css-root')?.remove()
})

test('触发与正文使用实际节点，正文自定义 id 仍可关联', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  host.style.padding = '180px 40px'
  let capability_!: ReturnType<typeof popover>
  dispose = render(() => {
    capability_ = configPlugin(popover)
    return (
      <>
        <Button use={capability_.plugins.trigger}>打开</Button>
        <Card id="自定义浮层" use={capability_.plugins.body}>
          说明
        </Card>
      </>
    )
  }, host)
  const {
    plugins: { trigger: popoverTrigger_, body: popoverBody_ },
    controller,
  } = capability_
  expect(controller.trigger).toBe(popoverTrigger_.controller)
  expect(controller.body).toBe(popoverBody_.controller)
  expect(controller.trigger.isOpen).toBe(controller.body.isOpen)
  expect(controller.isOpen).toBe(controller.trigger.isOpen)
  expect(controller.showPopover).toBe(controller.trigger.showPopover)
  expect(controller.hidePopover).toBe(controller.body.hidePopover)
  expect(controller.togglePopover).toBe(controller.trigger.togglePopover)
  const trigger = host.querySelector('button')!
  const body = host.querySelector<HTMLElement>('[popover]')!
  await expect.poll(() => trigger.popoverTargetElement).toBe(body)
  expect(getComputedStyle(body).display).toBe('none')
  expect(body.id).toBe('自定义浮层')
  expect(trigger.getAttribute('aria-controls')).toBe(body.id)
  expect(trigger.getAttribute('aria-haspopup')).toBe('dialog')
  await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('false')
  await userEvent.click(trigger)
  await expect.poll(() => body.matches(':popover-open')).toBe(true)
  expect(getComputedStyle(body).display).not.toBe('none')
  expect(body.getBoundingClientRect().bottom).toBeLessThanOrEqual(
    trigger.getBoundingClientRect().top,
  )
  await expect.poll(capability_.controller.trigger.isOpen.accessor).toBe(true)
  await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true')
  expect(val(capability_.controller.body.isOpen)).toBe(true)
  capability_.controller.body.hidePopover()
  await expect.poll(() => body.matches(':popover-open')).toBe(false)
  await expect.poll(() => getComputedStyle(body).display).toBe('none')
  await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('false')
  trigger.focus()
  await userEvent.keyboard('{Enter}')
  await expect.poll(() => body.matches(':popover-open')).toBe(true)
  await userEvent.keyboard('{Enter}')
  await expect.poll(() => body.matches(':popover-open')).toBe(false)
})

test('直接切换入口时定位和展开状态跟随新按钮，旧按钮退出后焦点仍回到新按钮', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  host.style.padding = '120px 20px'
  const firstEnabled = createState(true)
  let controller!: ReturnType<typeof popover>['controller']
  dispose = render(() => {
    const group_ = configPlugin(popover, { trigger: { hasPopup: 'menu' } })
    controller = group_.controller
    const { plugins: popover_ } = group_
    return (
      <>
        <Button use={source(firstEnabled, enabled => enabled ? popover_.trigger : undefined)}>甲</Button>
        <Button use={popover_.trigger} style={{ 'margin-left': '120px' }}>乙</Button>
        <Card use={popover_.body}><Button>操作</Button></Card>
      </>
    )
  }, host)
  const [first, second] = host.querySelectorAll('button')
  const body = host.querySelector<HTMLElement>('[popover]')!
  expect(body.id).not.toBe('')
  for (const trigger of [first, second]) {
    expect(trigger.getAttribute('aria-controls')).toBe(body.id)
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu')
  }
  await userEvent.click(first)
  await expect.poll(() => first.ariaExpanded).toBe('true')
  expect(second.popoverTargetElement).toBeNull()
  const left = body.getBoundingClientRect().left
  await userEvent.click(second)
  await expect.poll(() => second.ariaExpanded).toBe('true')
  expect(first.ariaExpanded).toBe('false')
  expect(first.popoverTargetElement).toBeNull()
  expect(body.getBoundingClientRect().left).toBeGreaterThan(left + 100)
  firstEnabled.set(false)
  flush()
  expect(first.popoverTargetElement).toBeNull()
  expect(first.hasAttribute('aria-controls')).toBe(false)
  expect(second.popoverTargetElement).toBe(body)
  expect(document.activeElement).toBe(body.querySelector('button'))
  await controller.hidePopover()
  expect(document.activeElement).toBe(second)
})

test('旧关闭请求与后续监听取消的打开都不能影响本次入口', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  let controller!: ReturnType<typeof popover>['controller']
  dispose = render(() => {
    const group_ = configPlugin(popover)
    controller = group_.controller
    const { plugins: popover_ } = group_
    return (
      <>
        <Card use={popover_.body}><Button>操作</Button></Card>
        <Button use={popover_.trigger}>甲</Button>
        <Button use={popover_.trigger}>乙</Button>
        <input />
      </>
    )
  }, host)
  const [, first, second] = host.querySelectorAll('button')
  const body = host.querySelector<HTMLElement>('[popover]')!
  body.addEventListener('beforetoggle', event => event.preventDefault(), { once: true })
  first.focus()
  expect(await controller.showPopover({ source: second })).toBe(false)
  expect(document.activeElement).toBe(first)
  expect(second.ariaExpanded).toBe('false')
  first.click()
  await expect.poll(() => first.ariaExpanded).toBe('true')
  const closing = controller.hidePopover({ restoreFocus: false })
  // 没有指针释放引发的外部关闭时，另一按钮的激活也应切换入口。
  second.click()
  expect(await closing).toBe(false)
  await expect.poll(() => second.ariaExpanded).toBe('true')
  expect(first.ariaExpanded).toBe('false')
  await controller.hidePopover()
  expect(document.activeElement).toBe(second)
  first.focus()
  await controller.showPopover({ source: first })
  await controller.showPopover({ source: second })
  await controller.hidePopover()
  expect(document.activeElement).toBe(second)
  const input = host.querySelector('input')!
  input.focus()
  await controller.showPopover({ source: second })
  input.focus()
  await controller.hidePopover()
  expect(document.activeElement).toBe(input)
})

test('手动浮层从不同来源打开后，任一关闭按钮都能将它收起', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  host.style.padding = '150px 20px'
  let controller!: ReturnType<typeof popover>['controller']
  dispose = render(() => {
    const group_ = configPlugin(popover, {
      trigger: { triggerAction: 'hide' },
      body: { popover: 'manual' },
    })
    controller = group_.controller
    const { plugins: popover_ } = group_
    return (
      <>
        <Button use={popover_.trigger}>关闭甲</Button>
        <Button use={popover_.trigger}>关闭乙</Button>
        <Card use={popover_.body}>说明</Card>
      </>
    )
  }, host)
  const [first, second] = host.querySelectorAll('button')
  const body = host.querySelector<HTMLElement>('[popover]')!
  await controller.showPopover({ source: first })
  await expect.poll(() => first.ariaExpanded).toBe('true')
  await userEvent.click(second)
  expect(body.matches(':popover-open')).toBe(false)
  await expect.poll(controller.isOpen.accessor).toBe(false)
  body.showPopover()
  await expect.poll(controller.isOpen.accessor).toBe(true)
  await userEvent.click(first)
  expect(body.matches(':popover-open')).toBe(false)
})

test('卸载打开的正文时按需恢复焦点，新正文接管全部显隐操作', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const onBeforeClose = vi.fn()
  let group_!: ReturnType<typeof popover>
  dispose = render(() => {
    group_ = configPlugin(popover, { body: { onBeforeClose } })
    return <><Button use={group_.plugins.trigger}>打开</Button><input /></>
  }, host)
  const { controller, plugins: popover_ } = group_
  const container = document.body.appendChild(document.createElement('section'))
  const removeFirst = render(() => <Card use={popover_.body}><Button>原操作</Button></Card>, container)
  const trigger = host.querySelector('button')!
  const input = host.querySelector('input')!
  const oldBody = trigger.popoverTargetElement!
  await controller.showPopover()
  expect(document.activeElement).toBe(oldBody.querySelector('button'))
  removeFirst()
  expect(document.activeElement).toBe(trigger)
  // 卸载时浏览器会发出一次关闭事件，恢复焦点不额外关闭。
  expect(onBeforeClose).toHaveBeenCalledTimes(1)
  expect(trigger.popoverTargetElement).toBeNull()
  const removeSecond = render(() => <Card use={popover_.body}>新正文</Card>, container)
  try {
    const body = trigger.popoverTargetElement!
    expect(body).not.toBe(oldBody)
    expect(body.textContent).toBe('新正文')
    expect(oldBody.hasAttribute('id')).toBe(false)
    expect(await controller.showPopover()).toBe(true)
    expect(body.matches(':popover-open')).toBe(true)
    expect(await controller.hidePopover()).toBe(true)
    expect(await controller.togglePopover()).toBe(true)
    expect(body.matches(':popover-open')).toBe(true)
    input.focus()
  } finally {
    removeSecond()
  }
  expect(document.activeElement).toBe(input)
  expect(onBeforeClose).toHaveBeenCalledTimes(3)
})

test('同一任务内卸载后不再写入原生触发目标', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => {
    const { plugins: popoverRoles_ } = configPlugin(popover)
    return (
      <>
        <Button use={popoverRoles_.trigger}>打开</Button>
        <Card use={popoverRoles_.body}>正文</Card>
      </>
    )
  }, host)
  const trigger = host.querySelector('button')!
  const target = vi.spyOn(trigger, 'popoverTargetElement', 'set')
  try {
    dispose()
    dispose = undefined
    target.mockClear()
    await new Promise(requestAnimationFrame)
    expect(target).not.toHaveBeenCalled()
  } finally {
    target.mockRestore()
  }
})

test('正文先挂载时建立原生目标，撤回任一角色后只保留当前关联', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const hasBody = createState(true)
  const hasTrigger = createState(true)
  let controller!: ReturnType<typeof popover>['controller']
  dispose = render(() => {
    const popover_ = configPlugin(popover)
    controller = popover_.controller
    const { plugins: popoverRoles_ } = popover_
    return (
      <>
        <Card use={source(hasBody, enabled => enabled ? popoverRoles_.body : undefined)}>正文</Card>
        <Button use={source(hasTrigger, enabled => enabled ? popoverRoles_.trigger : undefined)}>打开</Button>
      </>
    )
  }, host)
  const trigger = host.querySelector('button')!
  const body = host.querySelector<HTMLElement>('[popover]')!
  await expect.poll(() => trigger.popoverTargetElement).toBe(body)

  hasBody.set(false)
  flush()
  expect(trigger.popoverTargetElement).toBeNull()
  await expect(controller.showPopover().result).resolves.toBe(false)
  await expect(controller.togglePopover().result).resolves.toBe(false)
  await expect(controller.hidePopover().result).resolves.toBe(false)
  hasBody.set(true)
  flush()
  expect(trigger.popoverTargetElement).toBe(body)
  trigger.click()
  expect(body.matches(':popover-open')).toBe(true)

  hasTrigger.set(false)
  flush()
  expect(trigger.popoverTargetElement).toBeNull()
  hasTrigger.set(true)
  flush()
  expect(trigger.popoverTargetElement).toBe(body)
})

test('正文隐藏期间撤回角色，再显示时不恢复旧关联', () => {
  const host = document.body.appendChild(document.createElement('main'))
  const hasBody = createState(true)
  const shown = createState(true)
  dispose = render(() => {
    const { plugins: popoverRoles_ } = configPlugin(popover)
    return (
      <>
        <Button use={popoverRoles_.trigger}>打开</Button>
        <Card if={shown} use={source(hasBody, enabled => enabled ? popoverRoles_.body : undefined)}>正文</Card>
      </>
    )
  }, host)
  const trigger = host.querySelector('button')!
  const body = host.querySelector<HTMLElement>('[popover]')!
  expect(trigger.popoverTargetElement).toBe(body)

  shown.set(false)
  flush()
  expect(body.isConnected).toBe(false)
  expect(trigger.popoverTargetElement).toBeNull()
  hasBody.set(false)
  flush()
  shown.set(true)
  flush()
  expect(body.isConnected).toBe(true)
  expect(trigger.popoverTargetElement).toBeNull()
})

test.each([false, true])('组合创建作用域退出后宿主不可建立关联，先挂载=%s', mountFirst => {
  const host = document.body.appendChild(document.createElement('main'))
  const showBody = createState(mountFirst)
  const { plugins: popoverRoles_, disposeGroup } = createRoot(disposeGroup => ({
    plugins: configPlugin(popover).plugins,
    disposeGroup,
  }))
  try {
    dispose = render(() => (
      <>
        <Button use={popoverRoles_.trigger}>打开</Button>
        <Card if={showBody} use={popoverRoles_.body}>正文</Card>
      </>
    ), host)
    const trigger = host.querySelector('button')!
    if (mountFirst) expect(trigger.popoverTargetElement).toBe(host.querySelector('[popover]'))
    disposeGroup()
    showBody.set(true)
    flush()
    expect(trigger.isConnected).toBe(true)
    expect(host.querySelector('[popover]')?.isConnected).toBe(true)
    expect(trigger.popoverTargetElement).toBeNull()
  } finally {
    disposeGroup()
  }
})

test('关闭触发动作时保留锚定，不接管原生目标', () => {
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => {
    const { plugins: popoverRoles_ } = configPlugin(popover, { trigger: { triggerAction: false } })
    return (
      <>
        <Button use={popoverRoles_.trigger}>按钮</Button>
        <Card use={popoverRoles_.body}>正文</Card>
      </>
    )
  }, host)
  const trigger = host.querySelector('button')!
  const body = host.querySelector<HTMLElement>('[popover]')!
  expect(trigger.style.getPropertyValue('anchor-name')).toBe(body.style.getPropertyValue('position-anchor'))
  expect(trigger.popoverTargetElement).toBeNull()
  expect(trigger.hasAttribute('aria-expanded')).toBe(false)
  trigger.click()
  expect(body.matches(':popover-open')).toBe(false)
})

test('不同组合不串联，取消打开保持关闭', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const cancel = vi.fn(({ open, event }: { open: boolean; event: Event }) => {
    if (open) event.preventDefault()
  })
  let first_!: ReturnType<typeof popover>
  let second_!: ReturnType<typeof popover>
  dispose = render(() => {
    first_ = configPlugin(popover, { body: { popover: 'manual' } })
    second_ = configPlugin(popover, {
      body: { popover: 'manual', onBeforeToggle: cancel },
    })
    return (
      <>
        <Button use={first_.plugins.trigger}>第一项</Button>
        <Card use={first_.plugins.body}>第一正文</Card>
        <Button use={second_.plugins.trigger}>第二项</Button>
        <Card use={second_.plugins.body}>第二正文</Card>
      </>
    )
  }, host)
  const bodies = host.querySelectorAll<HTMLElement>('[popover]')
  first_.controller.trigger.showPopover()
  await expect.poll(() => bodies[0].matches(':popover-open')).toBe(true)
  second_.controller.body.showPopover()
  await expect.poll(() => cancel).toHaveBeenCalled()
  expect(bodies[1].matches(':popover-open')).toBe(false)
  expect(val(second_.controller.body.isOpen)).toBe(false)
  expect(bodies[0].matches(':popover-open')).toBe(true)
})

test('动态方向和间距跟随状态更新并在空值时回退', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const position = createState<AnchorPosition | undefined>(undefined)
  const gap = createState<AnchorGap | undefined>(undefined)
  dispose = render(() => {
    const {
      plugins: { trigger: popoverTrigger_, body: popoverBody_ },
    } = configPlugin(popover, {
      body: { $anchorPosition: position, $anchorGap: gap },
    })
    return (
      <>
        <Button use={popoverTrigger_}>打开</Button>
        <Card use={popoverBody_}>说明</Card>
      </>
    )
  }, host)
  const body = host.querySelector<HTMLElement>('[popover]')!
  await expect.poll(() => body.style.positionArea).toBe('top')
  await expect.poll(() => getComputedStyle(body).margin).toBe('4px')
  position.set('left')
  gap.set('lg')
  await expect.poll(() => body.style.positionArea).toBe('left')
  await expect.poll(() => getComputedStyle(body).margin).toBe('8px')
  await expect
    .poll(() => getComputedStyle(body).positionTryFallbacks)
    .toBe('flip-inline')
  gap.set('sm')
  await expect.poll(() => getComputedStyle(body).margin).toBe('2px')
  position.set('bottom')
  await expect.poll(() => body.style.positionArea).toBe('bottom')
  await expect.poll(() => getComputedStyle(body).positionTryFallbacks).toBe('flip-block')
  position.set(undefined)
  gap.set(undefined)
  await expect.poll(() => body.style.positionArea).toBe('top')
  await expect.poll(() => getComputedStyle(body).margin).toBe('4px')
})

test('触发节点移动时，浮层跟随锚点', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const left = createState(200)
  dispose = render(() => {
    const {
      plugins: { trigger: popoverTrigger_, body: popoverBody_ },
    } = configPlugin(popover)
    return (
      <>
        <Button
          use={popoverTrigger_}
          style={{
            position: 'fixed',
            get left() {
              return `${val(left)}px`
            },
            top: '140px',
          }}
        >
          目标
        </Button>
        <Card use={popoverBody_}>内容</Card>
      </>
    )
  }, host)
  const trigger = host.querySelector<HTMLButtonElement>('button')!
  const body = host.querySelector<HTMLElement>('[popover]')!
  await expect.poll(() => trigger.popoverTargetElement).toBe(body)
  await userEvent.click(trigger)
  await expect.poll(() => body.matches(':popover-open')).toBe(true)
  const before = body.getBoundingClientRect().left
  left.set(300)
  await expect.poll(() => trigger.getBoundingClientRect().left).toBe(300)
  await expect
    .poll(() => body.getBoundingClientRect().left)
    .toBeGreaterThan(before + 40)
})

test('滚动时浮层跟随锚点，锚点离开滚动区域后隐藏', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => {
    const {
      plugins: { trigger: popoverTrigger_, body: popoverBody_ },
    } = configPlugin(popover)
    return (
      <>
        <div
          data-scroller
          style={{
            'width': '300px',
            'height': '180px',
            'overflow': 'auto',
            'margin-top': '180px',
          }}
        >
          <div style={{ height: '600px', padding: '100px 20px' }}>
            <Button use={popoverTrigger_}>目标</Button>
          </div>
        </div>
        <Card use={popoverBody_} style={{ width: '120px' }}>
          正文
        </Card>
      </>
    )
  }, host)
  const scroller = host.querySelector<HTMLElement>('[data-scroller]')!
  const trigger = host.querySelector<HTMLButtonElement>('button')!
  const body = host.querySelector<HTMLElement>('[popover]')!
  await expect.poll(() => trigger.popoverTargetElement).toBe(body)
  await userEvent.click(trigger)
  await expect.poll(() => body.matches(':popover-open')).toBe(true)
  const before = body.getBoundingClientRect().top
  scroller.scrollTop = 50
  await expect
    .poll(() => body.getBoundingClientRect().top)
    .toBeLessThan(before - 40)
  scroller.scrollTop = 220
  await expect
    .poll(
      () =>
        trigger.getBoundingClientRect().bottom <
        scroller.getBoundingClientRect().top,
    )
    .toBe(true)
  const rect = body.getBoundingClientRect()
  const centerX = rect.x + rect.width / 2
  const centerY = rect.y + rect.height / 2
  expect(centerX).toBeGreaterThan(0)
  expect(centerX).toBeLessThan(window.innerWidth)
  expect(centerY).toBeGreaterThan(0)
  expect(centerY).toBeLessThan(window.innerHeight)
  await expect
    .poll(() => {
      return body.contains(document.elementFromPoint(centerX, centerY))
    })
    .toBe(false)
  expect(body.matches(':popover-open')).toBe(true)
  scroller.scrollTop = 50
  await expect
    .poll(() => {
      const current = body.getBoundingClientRect()
      return body.contains(
        document.elementFromPoint(
          current.x + current.width / 2,
          current.y + current.height / 2,
        ),
      )
    })
    .toBe(true)
})

test('翻向条件作用于正文后代和伪元素，不作用于容器自身', async () => {
  const handles = [
    rules('.FlipBody', { color: 'rgb(10, 20, 30)' }),
    rules(['.FlipBody', isPopoverFlipped], { color: 'rgb(40, 50, 60)' }),
    rules('.FlipChild', { color: 'rgb(100, 0, 0)' }),
    rules(['.FlipChild', isPopoverFlipped], { color: 'rgb(0, 0, 200)' }),
    rules(['.FlipChild', '&::before', isPopoverFlipped], { content: '"翻向"' }),
  ]
  cssRoot.mount()
  const host = document.body.appendChild(document.createElement('main'))
  const position = createState<AnchorPosition>('top')
  const top = createState(220)
  const left = createState(250)
  try {
    dispose = render(() => {
      const {
        plugins: { trigger: popoverTrigger_, body: popoverBody_ },
      } = configPlugin(popover, { body: { $anchorPosition: position } })
      return (
        <>
          <Button
            use={popoverTrigger_}
            style={{
              position: 'fixed',
              get top() {
                return `${val(top)}px`
              },
              get left() {
                return `${val(left)}px`
              },
            }}
          >
            目标
          </Button>
          <Card use={popoverBody_} class="FlipBody" style={{ width: '120px' }}>
            <span class="FlipChild">正文</span>
          </Card>
        </>
      )
    }, host)
    const trigger = host.querySelector<HTMLButtonElement>('button')!
    const body = host.querySelector<HTMLElement>('[popover]')!
    const child = host.querySelector<HTMLElement>('.FlipChild')!
    await expect.poll(() => trigger.popoverTargetElement).toBe(body)
    await userEvent.click(trigger)
    await expect.poll(() => body.matches(':popover-open')).toBe(true)
    expect(getComputedStyle(child).color).toBe('rgb(100, 0, 0)')
    top.set(4)
    await expect
      .poll(() => getComputedStyle(child).color)
      .toBe('rgb(0, 0, 200)')
    expect(getComputedStyle(child, '::before').content).toBe('"翻向"')
    expect(getComputedStyle(body).color).toBe('rgb(10, 20, 30)')
    position.set('right')
    top.set(220)
    left.set(window.innerWidth - 40)
    await expect
      .poll(
        () =>
          body.getBoundingClientRect().right <
          trigger.getBoundingClientRect().left,
      )
      .toBe(true)
    await expect
      .poll(() => getComputedStyle(child).color)
      .toBe('rgb(0, 0, 200)')
    expect(getComputedStyle(body).color).toBe('rgb(10, 20, 30)')
  } finally {
    handles.forEach(handle => handle.remove())
  }
})

test('Popover 不改变调用者的内容与材料样式', () => {
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => {
    const {
      plugins: { trigger: popoverTrigger_, body: popoverBody_ },
    } = configPlugin(popover)
    const style = {
      width: '180px',
      padding: '7px',
      background: 'rgb(20, 30, 40)',
      border: '3px solid rgb(60, 70, 80)',
    }
    return (
      <>
        <Button use={popoverTrigger_}>目标</Button>
        <Card use={popoverBody_} style={style}>
          正文
        </Card>
        <Card style={style}>对照</Card>
      </>
    )
  }, host)
  const [body, baseline] = host.querySelectorAll<HTMLElement>('.Card')
  const read = (element: HTMLElement) => {
    const style = getComputedStyle(element)
    return [
      style.width,
      style.padding,
      style.backgroundColor,
      style.borderTopWidth,
      style.borderTopColor,
    ]
  }
  expect(read(body)).toEqual(read(baseline))
})

test('默认打开与原生 toggle 事件共享打开状态', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const onToggle = vi.fn()
  let capability_!: ReturnType<typeof popover>
  dispose = render(() => {
    capability_ = configPlugin(popover, { body: { defaultOpen: true, onToggle } })
    return (
      <>
        <Button use={capability_.plugins.trigger}>目标</Button>
        <Card use={capability_.plugins.body}>正文</Card>
      </>
    )
  }, host)
  const body = host.querySelector<HTMLElement>('[popover]')!
  await expect.poll(() => body.matches(':popover-open')).toBe(true)
  await expect.poll(capability_.controller.body.isOpen.accessor).toBe(true)
  expect(val(capability_.controller.trigger.isOpen)).toBe(true)
  expect(onToggle).toHaveBeenCalledWith({
    open: true,
    event: expect.any(Event),
  })
  capability_.controller.trigger.togglePopover({ force: false })
  await expect.poll(() => body.matches(':popover-open')).toBe(false)
  await expect.poll(capability_.controller.body.isOpen.accessor).toBe(false)
})

test('默认打开只读取首次完成值，后续状态改变不再打开', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const initial = createState(false)
  dispose = render(() => {
    const {
      plugins: { trigger: popoverTrigger_, body: popoverBody_ },
    } = configPlugin(popover, { body: { defaultOpen: initial } })
    return (
      <>
        <Button use={popoverTrigger_}>目标</Button>
        <Card use={popoverBody_}>正文</Card>
      </>
    )
  }, host)
  const trigger = host.querySelector<HTMLButtonElement>('button')!
  const body = host.querySelector<HTMLElement>('[popover]')!
  await expect.poll(() => trigger.popoverTargetElement).toBe(body)
  expect(body.matches(':popover-open')).toBe(false)
  initial.set(true)
  await new Promise(done => setTimeout(done, 30))
  expect(body.matches(':popover-open')).toBe(false)
})

test('默认打开等待异步来源的首次值', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const initial = Promise.withResolvers<boolean>()
  dispose = render(() => {
    const {
      plugins: { trigger: popoverTrigger_, body: popoverBody_ },
    } = configPlugin(popover, { body: { defaultOpen: initial.promise } })
    return (
      <>
        <Button use={popoverTrigger_}>目标</Button>
        <Card use={popoverBody_}>正文</Card>
      </>
    )
  }, host)
  const body = host.querySelector<HTMLElement>('[popover]')!
  expect(body.matches(':popover-open')).toBe(false)
  initial.resolve(true)
  await expect.poll(() => body.matches(':popover-open')).toBe(true)
})

test('Before 可以拒绝打开，无过渡的每次实际切换只开始并完成一次', async () => {
  const before: string[] = []
  const toggle: boolean[] = []
  const process: string[] = []
  let reject = true
  const body = renderTransitionBody({
    $animation: { $duration: 0 },
    onBeforeToggle({ open }) {
      before.push(`通用:${open}`)
    },
    onBeforeOpen({ event }) {
      before.push('打开')
      if (reject) event.preventDefault()
    },
    onBeforeClose() {
      before.push('关闭')
    },
    onToggle({ open }) {
      toggle.push(open)
    },
    onOpenStart({ transaction }) {
      process.push('打开开始')
      transaction.onEnd(context =>
        expect(context.transaction).toBe(transaction),
      )
    },
    onOpenEnd() {
      process.push('打开完成')
    },
    onCloseStart() {
      process.push('关闭开始')
    },
    onCloseEnd() {
      process.push('关闭完成')
    },
    onCancel() {
      process.push('取消')
    },
  })
  body.showPopover()
  await new Promise(requestAnimationFrame)
  expect(body.matches(':popover-open')).toBe(false)
  expect(process).toEqual([])
  expect(toggle).toEqual([])
  reject = false
  body.showPopover()
  expect(hostTransitions(body)).toEqual([])
  body.hidePopover()
  await expect
    .poll(() => process)
    .toEqual(['打开开始', '打开完成', '关闭开始', '关闭完成'])
  expect(before).toEqual([
    '通用:true',
    '打开',
    '通用:true',
    '打开',
    '通用:false',
    '关闭',
  ])
  await expect.poll(() => toggle).toEqual([false])
})

test('打开状态回调同步关闭正文时，两次实际切换都交付完整过程', async () => {
  const phases: string[] = []
  const body = renderTransitionBody({
    $animation: { $duration: 0 },
    onToggle({ open }) {
      if (open) body.hidePopover()
    },
    onOpenStart() {
      phases.push('打开开始')
    },
    onOpenEnd() {
      phases.push('打开完成')
    },
    onCloseStart() {
      phases.push('关闭开始')
    },
    onCloseEnd() {
      phases.push('关闭完成')
    },
  })
  body.showPopover()
  await expect
    .poll(() => phases)
    .toEqual(['打开开始', '打开完成', '关闭开始', '关闭完成'])
  expect(body.matches(':popover-open')).toBe(false)
})

/** 用实际正文和原生显隐切换观测宿主属性；样式只属于本用例的夹具。 */
function renderTransitionBody(options: PopoverBodyOptions, css = '') {
  const host = document.body.appendChild(document.createElement('main'))
  host.appendChild(document.createElement('style')).textContent = css
  dispose = render(() => {
    const { plugins: popoverRoles_ } = configPlugin(popover, {
      body: { popover: 'manual', ...options },
    })
    return (
      <>
        <Button use={popoverRoles_.trigger}>触发</Button>
        <Card class="TransitionSubject" use={popoverRoles_.body}>
          <span>内容</span>
        </Card>
      </>
    )
  }, host)
  const body = host.querySelector<HTMLElement>('[popover]')!
  body.getBoundingClientRect()
  return body
}

function hostTransitions(body: HTMLElement) {
  return body
    .getAnimations()
    .filter(
      (animation): animation is CSSTransition =>
        animation instanceof CSSTransition,
    )
}

function transitionFor(body: HTMLElement, property: string) {
  return hostTransitions(body).find(
    animation => animation.transitionProperty === property,
  )
}

test('默认淡入淡出，关闭后自动退出顶层，宿主颜色动画不会延迟开关', async () => {
  const phases: string[] = []
  const body = renderTransitionBody({
    onOpenStart() {
      phases.push('打开开始')
    },
    onOpenEnd() {
      phases.push('打开完成')
    },
    onCloseStart() {
      phases.push('关闭开始')
    },
    onCloseEnd() {
      phases.push('关闭完成')
    },
  })
  body.style.opacity = '0.45'
  body.style.display = 'flex'
  body.showPopover()
  const color = body.animate({ color: ['red', 'blue'] }, 90_000)
  const opacity = transitionFor(body, 'opacity')!
  expect(opacity.effect!.getTiming().duration).toBe(160)
  expect(getComputedStyle(body).transitionTimingFunction.split(',')[0]).toBe(
    'ease',
  )
  await expect.poll(() => phases).toEqual(['打开开始', '打开完成'])
  expect(Number(getComputedStyle(body).opacity)).toBeCloseTo(0.45)
  expect(getComputedStyle(body).display).toBe('flex')
  expect(color.playState).toBe('running')
  body.hidePopover()
  expect(body.matches(':popover-open')).toBe(false)
  expect(getComputedStyle(body).display).not.toBe('none')
  expect(getComputedStyle(body).getPropertyValue('overlay')).toBe('auto')
  const fading = transitionFor(body, 'opacity')!
  fading.currentTime = Number(fading.effect!.getComputedTiming().endTime) * 0.94
  expect(Number(getComputedStyle(body).opacity)).toBeLessThan(0.05)
  await expect
    .poll(() => phases)
    .toEqual(['打开开始', '打开完成', '关闭开始', '关闭完成'])
  await expect.poll(() => body.getClientRects().length).toBe(0)
  expect(getComputedStyle(body).display).toBe('none')
  expect(getComputedStyle(body).getPropertyValue('overlay')).toBe('none')
})

for (const action of ['正文先隐藏', '中途取消退层动画']) {
  test(`${action}时按正文的实际关闭结果通知订阅者`, async () => {
    const notifications: string[] = []
    const body = renderTransitionBody({
      $animation: { $duration: 60_000 },
      onCloseStart({ transaction }) {
        notifications.push('开始')
        transaction.onEnd(() => notifications.push('订阅完成'))
        transaction.onCancel(() => notifications.push('订阅取消'))
      },
      onCloseEnd: () => notifications.push('完成'),
      onCancel({ transaction }) {
        if (transaction.direction === 'close') notifications.push('取消')
      },
    })
    body.showPopover()
    transitionFor(body, 'opacity')!.finish()
    await new Promise(requestAnimationFrame)
    body.hidePopover()
    await expect.poll(() => notifications).toEqual(['开始'])

    // 正文先隐藏会让浏览器撤销尚在进行的 overlay 过渡，两种操作都拒绝同一个完成信号。
    const overlay = transitionFor(body, 'overlay')!
    const finished = overlay.finished
    if (action === '正文先隐藏') {
      transitionFor(body, 'display')!.finish()
      expect(getComputedStyle(body).display).toBe('none')
    } else {
      overlay.cancel()
      expect(getComputedStyle(body).display).not.toBe('none')
    }
    await expect(finished).rejects.toMatchObject({ name: 'AbortError' })
    expect(notifications).toEqual(action === '正文先隐藏'
      ? ['开始', '完成', '订阅完成']
      : ['开始', '取消', '订阅取消'])
  })
}

for (const terminal of ['完成', '取消'] as const) {
  test(`${terminal}时配置回调和单个订阅抛错，后续订阅仍收到同一次事务`, async () => {
    const configuredError = new Error('配置回调异常')
    const subscribedError = new Error('订阅异常')
    const report = vi.spyOn(window, 'reportError').mockImplementation(() => {})
    const received = vi.fn()
    let opening: PopoverTransition | undefined
    function fail() {
      throw configuredError
    }
    try {
      const body = renderTransitionBody({
        $animation: { $duration: 60_000 },
        onOpenStart({ transaction }) {
          opening = transaction
          const subscribe = terminal === '完成' ? 'onEnd' : 'onCancel'
          transaction[subscribe](() => {
            throw subscribedError
          })
          transaction[subscribe](received)
        },
        onOpenEnd: fail,
        onCancel: fail,
      })
      body.showPopover()
      await expect.poll(() => opening).toBeDefined()
      const animation = transitionFor(body, 'opacity')!
      if (terminal === '完成') animation.finish()
      else animation.cancel()
      await expect.poll(() => received.mock.calls.length).toBe(1)
      expect(received.mock.calls[0][0].transaction).toBe(opening)
      expect(report.mock.calls.map(([error]) => error)).toEqual([
        configuredError,
        subscribedError,
      ])
    } finally {
      report.mockRestore()
    }
  })
}

for (const [label, animation, duration, easing] of [
  ['单独覆盖时长', { $duration: 800 }, 800, 'ease'],
  ['单独覆盖缓动', { $easing: 'linear' }, 160, 'linear'],
] as const) {
  test(`${label}时另一项沿用默认值，结束后登记不回放`, async () => {
    let opening!: PopoverTransition
    const ended = vi.fn()
    const body = renderTransitionBody({
      $animation: animation,
      onOpenStart({ transaction }) {
        opening = transaction
        transaction.onEnd(ended)
      },
    })
    body.showPopover()
    expect(transitionFor(body, 'opacity')!.effect!.getTiming().duration).toBe(
      duration,
    )
    expect(getComputedStyle(body).transitionTimingFunction.split(',')[0]).toBe(
      easing,
    )
    await expect.poll(() => ended.mock.calls.length, { timeout: 2500 }).toBe(1)
    expect(ended.mock.calls[0][0].transaction).toBe(opening)
    const late = vi.fn()
    opening.onEnd(late)
    expect(late).not.toHaveBeenCalled()
  })
}

test('连续反向建立独立过程，拒绝反向保留原段，卸载取消活动段', async () => {
  const sequence: string[] = []
  const starters: PopoverTransition[] = []
  const ends = vi.fn()
  const canceled: typeof starters = []
  const localCanceled: typeof starters = []
  let reject = false
  const start: NonNullable<PopoverBodyOptions['onOpenStart']> = ({
    transaction,
  }) => {
    starters.push(transaction)
    sequence.push(`开始:${transaction.direction}`)
    transaction.onEnd(ends)
    transaction.onCancel(context => {
      localCanceled.push(context.transaction)
    })
  }
  const body = renderTransitionBody({
    $animation: { $duration: 60_000 },
    onBeforeOpen({ event }) {
      if (reject) event.preventDefault()
    },
    onOpenStart: start,
    onCloseStart: start,
    onCancel({ transaction }) {
      canceled.push(transaction)
      sequence.push(`取消:${transaction.direction}`)
    },
  })
  body.showPopover()
  await expect.poll(() => starters.length).toBe(1)
  const opening = transitionFor(body, 'opacity')!
  expect(getComputedStyle(body).display).not.toBe('none')
  body.hidePopover()
  await expect.poll(() => starters.length).toBe(2)
  const closing =
    transitionFor(body, 'overlay') ?? transitionFor(body, 'opacity')!
  expect(opening.playState).toBe('idle')
  expect(getComputedStyle(body).display).not.toBe('none')
  expect(body.matches(':popover-open')).toBe(false)
  reject = true
  body.showPopover()
  await new Promise(requestAnimationFrame)
  expect(body.matches(':popover-open')).toBe(false)
  expect(canceled).toEqual([starters[0]])
  reject = false
  expect(hostTransitions(body)).toContain(closing)
  body.showPopover()
  await expect.poll(() => starters.length).toBe(3)
  const reopened = transitionFor(body, 'opacity')!
  const motions = [opening, closing, reopened]
  expect(new Set(motions).size).toBe(3)
  dispose!()
  dispose = undefined
  expect(sequence).toEqual([
    '开始:open',
    '取消:open',
    '开始:close',
    '取消:close',
    '开始:open',
    '取消:open',
  ])
  expect(new Set(starters).size).toBe(3)
  for (const [index, transaction] of starters.entries()) {
    expect(canceled[index]).toBe(transaction)
    expect(localCanceled[index]).toBe(transaction)
  }
  expect(body.isConnected).toBe(false)
  expect(ends).not.toHaveBeenCalled()
})

test('打开过程被反向取消时同步卸载，关闭过程不会在卸载后启动', async () => {
  const phases: string[] = []
  const body = renderTransitionBody({
    $animation: { $duration: 60_000 },
    onOpenStart() {
      phases.push('打开')
    },
    onCloseStart() {
      phases.push('关闭')
    },
    onCancel() {
      phases.push('取消')
      dispose!()
      dispose = undefined
    },
  })
  body.showPopover()
  await expect.poll(() => phases).toEqual(['打开'])
  body.hidePopover()
  await expect.poll(() => body.isConnected).toBe(false)
  await new Promise(requestAnimationFrame)
  expect(phases).toEqual(['打开', '取消'])
})

test('默认聚焦正文内第一个可聚焦节点，卸载时恢复原有 autofocus', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => {
    const {
      plugins: { trigger: popoverTrigger_, body: popoverBody_ },
    } = configPlugin(popover)
    return (
      <>
        <Button use={popoverTrigger_}>目标</Button>
        <Card use={popoverBody_}>
          <button disabled>禁用</button>
          <div hidden>
            <button>隐藏</button>
          </div>
          <div style={{ display: 'none' }}>
            <button>样式隐藏</button>
          </div>
          <input type="hidden" />
          <input data-first tabindex={-1} />
          <button autofocus>原有自动聚焦</button>
        </Card>
      </>
    )
  }, host)
  const trigger = host.querySelector<HTMLButtonElement>('button')!
  const body = host.querySelector<HTMLElement>('[popover]')!
  await expect.poll(() => trigger.popoverTargetElement).toBe(body)
  body.querySelector('[autofocus]')!.setAttribute('autofocus', 'original')
  await userEvent.click(trigger)
  await expect.poll(() => body.matches(':popover-open')).toBe(true)
  const first = body.querySelector('[data-first]')!
  expect(document.activeElement).toBe(first)
  expect(body.querySelector('[data-first]')?.hasAttribute('autofocus')).toBe(
    true,
  )
  const existing = [...body.querySelectorAll('button')].find(
    node => node.textContent === '原有自动聚焦',
  )!
  expect(existing.hasAttribute('autofocus')).toBe(false)
  dispose?.()
  dispose = undefined
  expect(first.hasAttribute('autofocus')).toBe(false)
  expect(existing.getAttribute('autofocus')).toBe('original')
})

test('createDomRef 指定正文中的焦点目标，关闭由浏览器恢复焦点', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  let capability_!: ReturnType<typeof popover>
  dispose = render(() => {
    const [focusTarget, receiveTarget] = createDomRef<HTMLButtonElement>()
    capability_ = configPlugin(popover, { body: { autoFocus: focusTarget } })
    return (
      <>
        <Button use={capability_.plugins.trigger}>打开</Button>
        <Card use={capability_.plugins.body}>
          <button autofocus>第一项</button>
          <Button domRef={receiveTarget}>指定目标</Button>
        </Card>
      </>
    )
  }, host)
  const trigger = host.querySelector<HTMLButtonElement>('button')!
  const body = host.querySelector<HTMLElement>('[popover]')!
  await expect.poll(() => trigger.popoverTargetElement).toBe(body)
  body.querySelector('[autofocus]')!.setAttribute('autofocus', 'original')
  const focus = vi.spyOn(trigger, 'focus')
  await userEvent.click(trigger)
  await expect.poll(() => document.activeElement?.textContent).toBe('指定目标')
  const existing = [...body.querySelectorAll('button')].find(
    node => node.textContent === '第一项',
  )!
  expect(existing.hasAttribute('autofocus')).toBe(false)
  capability_.controller.body.hidePopover()
  await expect.poll(() => body.matches(':popover-open')).toBe(false)
  expect(document.activeElement).toBe(trigger)
  expect(focus).not.toHaveBeenCalled()
  dispose?.()
  dispose = undefined
  expect(existing.getAttribute('autofocus')).toBe('original')
})

test('可以直接指定正文内的 HTMLElement 作为焦点目标', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const target = document.createElement('input')
  dispose = render(() => {
    const {
      plugins: { trigger: popoverTrigger_, body: popoverBody_ },
    } = configPlugin(popover, { body: { autoFocus: target } })
    return (
      <>
        <Button use={popoverTrigger_}>打开</Button>
        <Card use={popoverBody_}>
          <button>首项</button>
          {target}
        </Card>
      </>
    )
  }, host)
  const trigger = host.querySelector<HTMLButtonElement>('button')!
  const body = host.querySelector<HTMLElement>('[popover]')!
  await expect.poll(() => trigger.popoverTargetElement).toBe(body)
  await userEvent.click(trigger)
  expect(document.activeElement).toBe(target)
})

test('默认焦点跳过关闭 details 的内容，并允许子节点恢复可见性', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => {
    const {
      plugins: { trigger: popoverTrigger_, body: popoverBody_ },
    } = configPlugin(popover)
    return (
      <>
        <Button use={popoverTrigger_}>打开</Button>
        <Card use={popoverBody_}>
          <details>
            <summary hidden>折叠标题</summary>
            <input data-closed />
          </details>
          <div style={{ visibility: 'hidden' }}>
            <button style={{ visibility: 'visible' }}>可见焦点</button>
          </div>
          <button>后项</button>
        </Card>
      </>
    )
  }, host)
  const trigger = host.querySelector<HTMLButtonElement>('button')!
  const body = host.querySelector<HTMLElement>('[popover]')!
  await expect.poll(() => trigger.popoverTargetElement).toBe(body)
  await userEvent.click(trigger)
  expect(document.activeElement?.textContent).toBe('可见焦点')
  expect(body.querySelector('[data-closed]')?.hasAttribute('autofocus')).toBe(
    false,
  )
})

test('默认打开同样聚焦正文首项', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => {
    const {
      plugins: { trigger: popoverTrigger_, body: popoverBody_ },
    } = configPlugin(popover, { body: { defaultOpen: true } })
    return (
      <>
        <Button use={popoverTrigger_}>打开</Button>
        <Card use={popoverBody_}>
          <button>首项</button>
          <button>后项</button>
        </Card>
      </>
    )
  }, host)
  const body = host.querySelector<HTMLElement>('[popover]')!
  await expect.poll(() => body.matches(':popover-open')).toBe(true)
  await expect.poll(() => document.activeElement?.textContent).toBe('首项')
})

test('后续监听取消打开不移动焦点，卸载时恢复原有 autofocus', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => {
    const {
      plugins: { trigger: popoverTrigger_, body: popoverBody_ },
    } = configPlugin(popover)
    return (
      <>
        <Button use={popoverTrigger_}>打开</Button>
        <Card use={popoverBody_}>
          <button>首项</button>
          <button autofocus>原目标</button>
        </Card>
      </>
    )
  }, host)
  const trigger = host.querySelector<HTMLButtonElement>('button')!
  const body = host.querySelector<HTMLElement>('[popover]')!
  await expect.poll(() => trigger.popoverTargetElement).toBe(body)
  const existing = body.querySelector<HTMLElement>('[autofocus]')!
  existing.setAttribute('autofocus', 'original')
  body.addEventListener('beforetoggle', event => event.preventDefault(), {
    once: true,
  })
  await userEvent.click(trigger)
  expect(body.matches(':popover-open')).toBe(false)
  expect(document.activeElement).toBe(trigger)
  const first = body.querySelector('button')!
  expect(first.hasAttribute('autofocus')).toBe(true)
  dispose?.()
  dispose = undefined
  expect(existing.getAttribute('autofocus')).toBe('original')
  expect(first.hasAttribute('autofocus')).toBe(false)
})

for (const step of ['挂载', '取消', '退出作用域'] as const) {
  test(`正文引用先于挂载交付，${step}后打开请求得到对应结果`, async () => {
    const host = document.createElement('main')
    let request!: TaskResult<boolean>
    dispose = render(() => {
      const { controller, plugins: popoverRoles_ } = configPlugin(popover)
      request = controller.showPopover()
      return (
        <>
          <Button use={popoverRoles_.trigger}>打开</Button>
          <Card use={popoverRoles_.body}>正文</Card>
        </>
      )
    }, host)
    const body = host.querySelector<HTMLElement>('[popover]')!
    expect(body.isConnected).toBe(false)
    const show = vi.spyOn(body, 'showPopover')
    const checked = vi.spyOn(body, 'isConnected', 'get')
    const success = Promise.resolve(request.isSuccess)
    await expect.poll(() => checked.mock.calls.length).toBeGreaterThan(0)
    expect(request.closed).toBe(false)
    expect(show).not.toHaveBeenCalled()

    if (step === '挂载') {
      document.body.append(host)
      expect(await success).toBe(true)
      expect(show).toHaveBeenCalledTimes(1)
      expect(body.matches(':popover-open')).toBe(true)
      return
    }
    if (step === '取消') {
      const reason = new DOMException('取消打开', 'AbortError')
      request.cancel(reason)
      await expect(request.result).rejects.toBe(reason)
    } else {
      dispose!()
      dispose = undefined
      await expect(request.result).resolves.toBe(false)
    }
    expect(await success).toBe(false)
    checked.mockClear()
    // 文档发生变化后，已结束的请求应停止检查仍未连接的节点。
    document.body.append(document.createElement('span'))
    await Promise.resolve()
    expect(checked).not.toHaveBeenCalled()
    document.body.append(body)
    await new Promise(requestAnimationFrame)
    expect(show).not.toHaveBeenCalled()
    expect(body.matches(':popover-open')).toBe(false)
  })
}

test('正文交付前发出的切换请求在首次交付后执行', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  let pending!: TaskResult<boolean>
  dispose = render(() => {
    const { controller, plugins: popoverRoles_ } = configPlugin(popover)
    pending = controller.togglePopover({ force: true })
    return <Card use={popoverRoles_.body}>正文</Card>
  }, host)
  expect(await pending.result).toBe(true)
  expect(host.querySelector('[popover]')!.matches(':popover-open')).toBe(true)
})

test('正文从未交付时，组合退出也会结束等待中的显隐指令', async () => {
  const { controller, release } = createRoot(release => ({
    controller: configPlugin(popover).controller,
    release,
  }))
  const pending = [controller.showPopover(), controller.hidePopover(), controller.togglePopover()]
  await new Promise(requestAnimationFrame)
  expect(pending.every(request => !request.closed)).toBe(true)
  release()
  await expect.poll(() => pending.every(request => request.closed)).toBe(true)
  for (const request of pending) await expect(request.result).resolves.toBe(false)
})

test('正文就绪后显隐不等浏览器空闲，取消仍阻止原生操作', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  let controller!: ReturnType<typeof popover>['controller']
  dispose = render(() => {
    const popover_ = configPlugin(popover)
    controller = popover_.controller
    return <Card use={popover_.plugins.body}>说明</Card>
  }, host)
  const body = host.querySelector<HTMLElement>('[popover]')!
  const idle = vi.spyOn(window, 'requestIdleCallback').mockImplementation(() => {
    throw new Error('交互不应等待空闲回调')
  })
  try {
    expect(await controller.showPopover().result).toBe(true)
    expect(body.matches(':popover-open')).toBe(true)
    for (const request of [controller.hidePopover, controller.togglePopover]) {
      const pending = request()
      const reason = new Error('取消关闭')
      pending.cancel(reason)
      await expect(pending.result).rejects.toBe(reason)
      expect(body.matches(':popover-open')).toBe(true)
    }
    expect(await controller.hidePopover().result).toBe(true)
    expect(body.matches(':popover-open')).toBe(false)
    expect(await controller.togglePopover().result).toBe(true)
    expect(body.matches(':popover-open')).toBe(true)
  } finally {
    idle.mockRestore()
  }
})

test('显隐指令同步返回 TaskResult，支持等待和取消未执行的操作', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  let capability_!: ReturnType<typeof popover>
  dispose = render(() => {
    capability_ = configPlugin(popover)
    return (
      <>
        <Button use={capability_.plugins.trigger}>打开</Button>
        <Card use={capability_.plugins.body}>说明</Card>
      </>
    )
  }, host)
  const body = host.querySelector<HTMLElement>('[popover]')!
  const controller = capability_.controller
  const canceled = controller.showPopover.lazyExec()
  expect(typeof canceled.cancel).toBe('function')
  canceled.cancel()
  const rejected = canceled.result.catch(error => error)
  expect((await rejected).name).toBe('AbortError')
  expect(await canceled.isSuccess).toBe(false)
  expect(body.matches(':popover-open')).toBe(false)

  const shown = controller.showPopover()
  expect(await shown.result).toBe(true)
  expect(await shown.isSuccess).toBe(true)
  expect(body.matches(':popover-open')).toBe(true)
  expect(await controller.showPopover().isSuccess).toBe(true)
  const toggled = controller.togglePopover({ force: false })
  expect(await toggled.result).toBe(true)
  expect(await toggled.isSuccess).toBe(true)
  expect(body.matches(':popover-open')).toBe(false)
  expect(await controller.togglePopover().isSuccess).toBe(true)
  expect(body.matches(':popover-open')).toBe(true)
  const hidden = controller.hidePopover()
  expect(await hidden.result).toBe(true)
  expect(await hidden.isSuccess).toBe(true)
  expect(body.matches(':popover-open')).toBe(false)
  expect(await controller.hidePopover().isSuccess).toBe(true)

  body.addEventListener('beforetoggle', event => event.preventDefault(), {
    once: true,
  })
  const blocked = controller.togglePopover({ force: true })
  expect(await blocked.result).toBe(false)
  expect(await blocked.isSuccess).toBe(false)
  expect(body.matches(':popover-open')).toBe(false)

  const nativeError = new DOMException('原生调用失败', 'InvalidStateError')
  vi.spyOn(body, 'showPopover').mockImplementationOnce(() => {
    throw nativeError
  })
  const failed = controller.showPopover()
  await expect(failed.result).rejects.toBe(nativeError)
  expect(await failed.isSuccess).toBe(false)
})
