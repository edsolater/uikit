/**
 * 从包入口验证共用菜单的浏览器交互。
 *
 * 在真实按钮、正文和动态菜单项上检查焦点、位置与命令。
 *
 * 让键盘、指针和无障碍引用指向同一个可见选项。
 */
import { afterEach, expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import {
  Button, Card, For, Input, Show, Text, UIKitRoot, configPlugin, createState, flush, menu, render, val,
  type MenuController,
} from '@/index'

let dispose: () => void
afterEach(() => {
  dispose()
  document.body.replaceChildren()
})

/**
 * 让两个按钮共用一组可重排的操作，输入框用来检验焦点是否已离开菜单。
 * @returns 实际节点、动态列表、选择记录和公开读数
 * @example
 * const { first, body } = mountActions()
 * await userEvent.click(first)
 * expect(activeItem(body).textContent).toBe('复制')
 */
function mountActions() {
  const host = document.body.appendChild(document.createElement('main'))
  const items = createState(['复制', '改名', '删除'])
  const onSelect = vi.fn()
  let controller!: MenuController<string>
  dispose = render(() => {
    const actions_ = configPlugin(menu<string>, { items, onSelect, isDisabled: id => id === '删除' })
    controller = actions_.controller
    return <UIKitRoot>
      <Button use={actions_.plugins.trigger}>工具栏</Button>
      <Card use={actions_.plugins.body}>
        <For each={items}>
          {id => <Text use={controller.item(id)}><Text inline>{id}</Text></Text>}
        </For>
      </Card>
      <Button use={actions_.plugins.trigger}>页尾</Button>
      <Input />
    </UIKitRoot>
  }, host)
  const [first, second] = host.querySelectorAll('button')
  const body = host.querySelector<HTMLElement>('[role=menu]')!
  const input = host.querySelector('input')!
  return { first, second, body, input, items, onSelect, controller }
}

/**
 * 从可访问性引用取得本层唯一的高亮项。
 * @param body - 持有活动引用的菜单正文
 * @returns 当前菜单项的实际节点
 */
function activeItem(body: HTMLElement) {
  const item = document.getElementById(body.getAttribute('aria-activedescendant')!)!
  expect(item.closest('[role=menu]')).toBe(body)
  expect(item.role).toBe('menuitem')
  expect([...body.querySelectorAll('[data-active=true]')]).toEqual([item])
  return item
}

test('两个入口共用正文，↑ 从末项开始，取消和执行后返回实际触发按钮', async () => {
  const { first, second, body, controller, onSelect } = mountActions()
  expect(body.ariaLabel).toBeTruthy()
  for (const trigger of [first, second]) {
    expect(trigger.ariaHasPopup).toBe('menu')
    expect(document.getElementById(trigger.getAttribute('aria-controls')!)).toBe(body)
  }
  await userEvent.click(first)
  await expect.poll(() => document.activeElement).toBe(body)
  expect(activeItem(body).textContent).toBe('复制')
  expect(first.ariaExpanded).toBe('true')
  await userEvent.keyboard('{Escape}')
  await expect.poll(() => document.activeElement).toBe(first)
  second.focus()
  await userEvent.keyboard('{ArrowUp}')
  await expect.poll(() => document.activeElement).toBe(body)
  expect(second.ariaExpanded).toBe('true')
  expect(first.ariaExpanded).toBe('false')
  expect(activeItem(body).ariaDisabled).toBe('true')
  await userEvent.keyboard('{Enter}{Space}{ArrowRight}')
  // Playwright 会主动跳过 aria-disabled 元素，按真实坐标点击以核对插件的禁用判断。
  await userEvent.click(activeItem(body), { force: true })
  expect(onSelect).not.toHaveBeenCalled()
  await userEvent.keyboard('{ArrowDown}')
  expect(val(controller.current)).toBe('复制')
  await userEvent.keyboard('{ArrowUp}{Home}{End}{ArrowUp}{ArrowRight}{ArrowLeft}')
  expect(activeItem(body).textContent).toBe('改名')
  await userEvent.keyboard('{Space}')
  await expect.poll(() => document.activeElement).toBe(second)
  expect(onSelect.mock.calls).toEqual([['改名']])
})

test('Tab 和 Shift+Tab 可从菜单顺序离开，卸载后旧节点不再处理命令', async () => {
  const { first, second, body, onSelect } = mountActions()
  await userEvent.click(first)
  await userEvent.keyboard('{Tab}')
  await expect.poll(() => body.matches(':popover-open')).toBe(false)
  expect(document.activeElement).toBe(second)
  await userEvent.click(first)
  await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
  await expect.poll(() => body.matches(':popover-open')).toBe(false)
  expect(document.activeElement).toBe(first)
  await userEvent.click(second)
  const item = activeItem(body)
  dispose()
  item.click()
  body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
  expect(onSelect).not.toHaveBeenCalled()
})

test('取消打开不移焦，点击项内文字只执行一次，外部输入和业务转移的焦点不被抢回', async () => {
  const { first, second, body, input, onSelect } = mountActions()
  body.addEventListener('beforetoggle', event => event.preventDefault(), { once: true })
  await userEvent.click(first)
  expect(document.activeElement).toBe(first)
  expect(first.ariaExpanded).toBe('false')
  await userEvent.keyboard('{Enter}')
  await expect.poll(() => document.activeElement).toBe(body)
  await userEvent.click(input)
  await userEvent.keyboard('abc')
  expect(input.value).toBe('abc')
  await userEvent.click(second)
  const label = body.querySelectorAll<HTMLElement>('[role=menuitem] span')[1]!
  await userEvent.hover(label)
  expect(activeItem(body).textContent).toBe('改名')
  onSelect.mockImplementation(() => input.focus())
  await userEvent.click(label)
  await expect.poll(() => body.matches(':popover-open')).toBe(false)
  expect(document.activeElement).toBe(input)
  expect(onSelect.mock.calls).toEqual([['改名']])
})

test('重排保留当前标识，移除后取首项，长列表滚动到当前项，清空时撤回活动引用', async () => {
  const { first, body, items, controller } = mountActions()
  first.focus()
  await userEvent.keyboard('{ArrowDown}{ArrowDown}')
  await expect.poll(() => val(controller.current)).toBe('改名')
  items.set(['删除', '复制', '改名'])
  flush()
  expect(activeItem(body).textContent).toBe('改名')
  items.set(['删除', '复制'])
  flush()
  expect(activeItem(body).textContent).toBe('删除')
  items.set(['改名', '删除', ...Array.from({ length: 50 }, (_, index) => String(index))])
  flush()
  expect(activeItem(body).textContent).toBe('删除')
  await userEvent.keyboard('{End}')
  const last = activeItem(body)
  expect(last.textContent).toBe('49')
  expect(body.scrollTop).toBeGreaterThan(0)
  expect(last.getBoundingClientRect().bottom).toBeLessThanOrEqual(body.getBoundingClientRect().bottom + 1)
  items.set([])
  await expect.poll(() => val(controller.isOpen)).toBe(false)
  expect(body.hasAttribute('aria-activedescendant')).toBe(false)
  expect(val(controller.current)).toBeUndefined()
})

/**
 * 父子层共用“复制”这个业务标识，另一分支可动态禁用。
 * @param withExport - 默认同时挂载导出正文，传 false 可稍后再挂载
 * @returns 入口按钮、根层和分享正文、动态列表、导出挂载开关和收到的命令
 * @example
 * const { trigger, share } = mountBranches()
 * await userEvent.click(trigger)
 * await userEvent.keyboard('{ArrowDown}{ArrowRight}')
 * await expect.poll(() => document.activeElement).toBe(share)
 */
function mountBranches(withExport = true) {
  const host = document.body.appendChild(document.createElement('main'))
  const onSelect = vi.fn()
  const onShare = vi.fn()
  const items = createState(['复制', '分享', '导出'])
  const disabled = createState(true)
  const showExport = createState(withExport)
  dispose = render(() => {
    const actions_ = configPlugin(menu<string>, {
      items, onSelect, isDisabled: id => id === '导出' && val(disabled),
    })
    const share_ = configPlugin(actions_.controller.submenu<string>, {
      id: '分享', items: ['复制'], onSelect: onShare,
    })
    const export_ = configPlugin(actions_.controller.submenu<number>, {
      id: '导出', items: [0], onSelect,
    })
    return <UIKitRoot>
      <Button use={actions_.plugins.trigger}>工具栏</Button>
      <Button use={actions_.plugins.trigger}>页尾</Button>
      <Card use={actions_.plugins.body}>
        <For each={items}>
          {id => <Text use={id === '分享' ? share_.plugins.trigger : id === '导出'
            ? export_.plugins.trigger : actions_.controller.item(id)}>{id}</Text>}
        </For>
      </Card>
      <Card use={share_.plugins.body}><Text use={share_.controller.item('复制')}>复制链接</Text></Card>
      <Show when={showExport}>
        <Card use={export_.plugins.body}><Text use={export_.controller.item(0)}>文档</Text></Card>
      </Show>
      <Input />
    </UIKitRoot>
  }, host)
  const [, trigger] = host.querySelectorAll('button')
  const [root, share] = host.querySelectorAll<HTMLElement>('[role=menu]')
  return { trigger, root, share, items, disabled, onSelect, onShare, showExport }
}

test('从页尾进入分享，Esc 回到父项，再按 Esc 回到页尾，按住 Enter 不穿过子层', async () => {
  const { trigger, root, share, onSelect, onShare } = mountBranches()
  await userEvent.click(trigger)
  const first = activeItem(root)
  await userEvent.keyboard('{ArrowDown}{ArrowRight}')
  await expect.poll(() => document.activeElement).toBe(share)
  const branch = activeItem(root)
  expect(first.id).not.toBe(activeItem(share).id)
  expect(root.matches(':popover-open')).toBe(true)
  expect(branch.textContent).toBe('分享')
  expect(branch.ariaHasPopup).toBe('menu')
  expect(branch.ariaExpanded).toBe('true')
  expect(branch.getAttribute('aria-controls')).toBe(share.id)
  expect(share.getAttribute('aria-labelledby')).toBe(branch.id)
  expect(share.getBoundingClientRect().left).toBeGreaterThanOrEqual(branch.getBoundingClientRect().right)
  await userEvent.keyboard('{Escape}')
  await expect.poll(() => document.activeElement).toBe(root)
  expect(branch.ariaExpanded).toBe('false')
  expect(activeItem(root)).toBe(branch)
  await userEvent.keyboard('{Escape}')
  await expect.poll(() => document.activeElement).toBe(trigger)
  await userEvent.keyboard('{Space}{ArrowDown}{Enter}')
  await expect.poll(() => document.activeElement).toBe(share)
  share.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, cancelable: true }))
  expect(onShare).not.toHaveBeenCalled()
  await userEvent.keyboard('{ArrowLeft}')
  await expect.poll(() => document.activeElement).toBe(root)
  await userEvent.keyboard('{Space}{Enter}')
  await expect.poll(() => document.activeElement).toBe(trigger)
  expect(onShare.mock.calls).toEqual([['复制']])
  expect(onSelect).not.toHaveBeenCalled()
  expect(document.querySelector('[role=menu]:popover-open')).toBeNull()
})

test('子层 Tab 退出整条菜单，指针激活子项只通知该层一次', async () => {
  const { trigger, root, share, onSelect, onShare } = mountBranches()
  const [, branch] = root.querySelectorAll<HTMLElement>('[role=menuitem]')
  await userEvent.click(trigger)
  await userEvent.click(branch)
  await expect.poll(() => document.activeElement).toBe(share)
  await userEvent.keyboard('{Tab}')
  await expect.poll(() => document.querySelector('[role=menu]:popover-open')).toBeNull()
  expect(document.activeElement).toBe(document.querySelector('input'))
  await userEvent.click(trigger)
  await userEvent.click(branch)
  await userEvent.click(activeItem(share))
  await expect.poll(() => document.activeElement).toBe(trigger)
  expect(onShare.mock.calls).toEqual([['复制']])
  expect(onSelect).not.toHaveBeenCalled()
})

test('指针可切换分支，禁用项不能展开，撤回父项关闭子层', async () => {
  const { trigger, root, share, disabled, items, onSelect } = mountBranches()
  await userEvent.click(trigger)
  const [, branch, other] = root.querySelectorAll<HTMLElement>('[role=menuitem]')
  const save = document.getElementById(other.getAttribute('aria-controls')!)!
  const feedback = getComputedStyle(other)
  expect(feedback.userSelect).toBe('none')
  expect(feedback.cursor).toBe('not-allowed')
  expect(feedback.opacity).toBe('0.55')
  await userEvent.keyboard('{End}{ArrowRight}{Enter}{Space}')
  await userEvent.click(other, { force: true })
  expect(save.matches(':popover-open')).toBe(false)
  disabled.set(false)
  flush()
  expect(feedback.cursor).toBe('pointer')
  expect(feedback.opacity).toBe('1')
  await userEvent.click(branch)
  await expect.poll(() => document.activeElement).toBe(share)
  await userEvent.click(other)
  await expect.poll(() => document.activeElement).toBe(save)
  expect(share.matches(':popover-open')).toBe(false)
  items.set(['复制', '分享'])
  await expect.poll(() => save.matches(':popover-open')).toBe(false)
  expect(activeItem(root).textContent).toBe('复制')
  expect(document.activeElement).toBe(root)
  expect(onSelect).not.toHaveBeenCalled()
})

test('两份同名菜单各自引用本层节点，双击退场中的叶项只执行一次', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const onSelect = vi.fn()
  dispose = render(() => <UIKitRoot>
    <For each={['清单', '文档']}>
      {name => {
        const { plugins: menu_, controller } = configPlugin(menu, {
          items: ['复制'], onSelect: id => onSelect(name, id),
        })
        return <>
          <Button use={menu_.trigger}>{name}</Button>
          <Card use={menu_.body}><Text use={controller.item('复制')}>复制</Text></Card>
        </>
      }}
    </For>
  </UIKitRoot>, host)
  const buttons = host.querySelectorAll('button')
  const bodies = host.querySelectorAll<HTMLElement>('[role=menu]')
  for (const [index, button] of buttons.entries()) {
    const body = bodies[index]!
    expect(document.getElementById(button.getAttribute('aria-controls')!)).toBe(body)
    await userEvent.click(button)
    const item = activeItem(body)
    await userEvent.dblClick(item)
    await expect.poll(() => body.matches(':popover-open')).toBe(false)
  }
  expect(onSelect.mock.calls).toEqual([['清单', '复制'], ['文档', '复制']])
})

test('已离开分支后才挂载的子菜单不会夺走焦点', async () => {
  const { trigger, root, showExport, disabled } = mountBranches(false)
  disabled.set(false)
  await userEvent.click(trigger)
  await userEvent.keyboard('{End}{ArrowRight}{Home}')
  showExport.set(true)
  await new Promise(requestAnimationFrame)
  await new Promise(requestAnimationFrame)
  expect(document.activeElement).toBe(root)
  expect(activeItem(root).textContent).toBe('复制')
  expect(document.querySelectorAll('[role=menu]:popover-open')).toHaveLength(1)
})

test('列表已移除的固定节点不能展开子菜单，也不能执行命令', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const items = createState(['复制', '分享', '改名'])
  const onSelect = vi.fn()
  dispose = render(() => {
    const actions_ = configPlugin(menu<string>, { items, onSelect })
    const share_ = configPlugin(actions_.controller.submenu<string>, {
      id: '分享', items: ['链接'], onSelect,
    })
    return <UIKitRoot>
      <Button use={actions_.plugins.trigger}>更多</Button>
      <Card use={actions_.plugins.body}>
        <Text use={actions_.controller.item('复制')}>复制</Text>
        <Text use={share_.plugins.trigger}>分享</Text>
        <Text use={actions_.controller.item('改名')}>改名</Text>
      </Card>
      <Card use={share_.plugins.body}><Text use={share_.controller.item('链接')}>链接</Text></Card>
    </UIKitRoot>
  }, host)
  const [root, share] = host.querySelectorAll<HTMLElement>('[role=menu]')
  const [first, branch, leaf] = root.querySelectorAll<HTMLElement>('[role=menuitem]')
  await userEvent.click(host.querySelector('button')!)
  await userEvent.click(branch)
  await expect.poll(() => document.activeElement).toBe(share)
  items.set(['复制'])
  await expect.poll(() => document.activeElement).toBe(root)
  await userEvent.click(branch)
  expect(share.matches(':popover-open')).toBe(false)
  await userEvent.click(leaf)
  expect(onSelect).not.toHaveBeenCalled()
  expect(activeItem(root)).toBe(first)
  await userEvent.keyboard('{Enter}')
  expect(onSelect.mock.calls).toEqual([['复制']])
})
