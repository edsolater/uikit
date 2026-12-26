/**
 * Menu 组件的浏览器测试。
 *
 * 从包入口传入动作树，在真实按钮和菜单上检查交互、焦点与回调。
 *
 * 自定义呈现或更新数据后，用户仍应能认出并执行当前动作。
 */
import { expect, expectTypeOf, onTestFinished, test, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import {
  Button, Card, Input, Menu, Text, UIKitRoot, createState, flush, menu, render,
  type JSXElement, type MenuItem, type MenuProps,
} from '@/index'

/**
 * 在菜单后放一个输入框，用它检验焦点交接。
 * @param view - 从包入口创建菜单的业务调用
 * @returns 真实按钮和外部输入框
 */
function mountMenu(view: () => JSXElement) {
  /** 当前用例的挂载容器。 */
  const host = document.body.appendChild(document.createElement('main'))
  /** 用例结束后释放菜单与浮层。 */
  const dispose = render(() => <UIKitRoot>{view()}<Input /></UIKitRoot>, host)
  onTestFinished(() => { dispose(); host.remove() })
  return { trigger: host.querySelector('button')!, input: host.querySelector('input')! }
}

/**
 * 确认展开的按钮或分支把真实焦点交给它所指的菜单。
 * @param opener - 触发本层的按钮或分支项
 * @returns 已打开并持有焦点的正文
 */
async function focusedMenu(opener: HTMLElement) {
  /** 展开状态与键盘事件应属于同一层。 */
  const body = document.getElementById(opener.getAttribute('aria-controls')!)!
  await expect.element(body).toHaveFocus()
  expect(body.matches('[role=menu]:popover-open')).toBe(true)
  expect(opener.ariaHasPopup).toBe('menu')
  expect(opener.ariaExpanded).toBe('true')
  return body
}

/**
 * 只取本层的菜单项，排除嵌套卡片的行。
 * @param body - 当前菜单正文
 * @returns 本层按显示顺序排列的行
 */
function rows(body: HTMLElement) {
  return [...body.querySelectorAll<HTMLElement>('[role=menuitem]')]
    .filter(row => row.closest('[role=menu]') === body)
}

/**
 * 确认本层活动引用与唯一高亮行一致。
 * @param body - 要检查的菜单正文
 * @returns 正在操作的菜单项
 */
function activeItem(body: HTMLElement) {
  /** 屏幕阅读器取得的当前项。 */
  const item = document.getElementById(body.getAttribute('aria-activedescendant')!)!
  expect(rows(body).filter(row => row.dataset.active === 'true')).toEqual([item])
  return item
}

test('包根保留 menu，Menu 的项只能是叶项或分支', () => {
  expect(menu).toBeTypeOf('function')
  expectTypeOf<{ label: string; onSelect: () => void; items: MenuItem[] }>().not.toExtend<MenuItem>()
  expectTypeOf<{ label: string }>().not.toExtend<MenuItem>()
  expectTypeOf<{ label: string; onSelect: string }>().not.toExtend<MenuItem>()
})

/** 三处定制可以分别提供，也能在同一棵树上组合。 */
const custom = {
  // 用省略号替换入口文字。
  renderTrigger({ triggerProps, label }) {
    expectTypeOf(label).toEqualTypeOf<string>()
    expectTypeOf(triggerProps).not.toBeAny()
    return <Button plain shadowProps={triggerProps}>···</Button>
  },
  // 分支名称只作为子卡片标题。
  renderCard({ cardProps, children, parent }) {
    expectTypeOf(parent).toEqualTypeOf<MenuItem | undefined>()
    expectTypeOf(cardProps).not.toBeAny()
    expectTypeOf(children).not.toBeAny()
    return <Card shadowProps={cardProps}>
      {parent && <Text tone="hint">{parent.label}</Text>}
      {children}
    </Card>
  },
  // 分支用两个并列节点显示图标和名称，禁用叶项补充权限提示。
  renderItem(item) {
    expectTypeOf(item).toEqualTypeOf<MenuItem>()
    if (item.items) return <><Text inline>★</Text><Text inline>{item.label}</Text></>
    return <Text inline>{item.label}{item.disabled && '需授权'}</Text>
  },
} satisfies Pick<MenuProps, 'renderTrigger' | 'renderCard' | 'renderItem'>

/** 对照默认用法，检查单独替换任一部分时其余能力仍然可用。 */
const variants = [
  { name: '默认', props: {} },
  { name: '定制入口', props: { renderTrigger: custom.renderTrigger } },
  { name: '定制卡片', props: { renderCard: custom.renderCard } },
  { name: '定制行内容', props: { renderItem: custom.renderItem } },
  { name: '组合定制', props: custom },
]

for (const { name, props } of variants) {
  test(`${name}菜单逐层取消，禁用项可定位，点击、回车和空格各执行一次`, async () => {
    /** 同一批操作按实际执行顺序记录，取消和禁用都不应留下记录。 */
    const selected = vi.fn()
    const { trigger, input } = mountMenu(() => <Menu
      label="更多操作"
      items={[
        { label: '创建副本', onSelect: () => selected('副本') },
        { label: '分享', items: [
          { label: '复制链接', onSelect: () => selected('链接') },
          { label: '发送邮件', onSelect: () => selected('邮件') },
        ] },
        { label: '删除', disabled: true, onSelect: () => selected('删除') },
      ]}
      {...props}
    />)
    // 从末项打开，尝试用键盘和指针执行禁用动作。
    await expect.element(trigger).toHaveAccessibleName('更多操作')
    expect(trigger.textContent).toContain('renderTrigger' in props ? '···' : '更多操作')
    trigger.focus()
    await userEvent.keyboard('{ArrowUp}')
    const root = await focusedMenu(trigger)
    const disabled = activeItem(root)
    expect(disabled.ariaDisabled).toBe('true')
    expect(disabled.textContent).toBe('renderItem' in props ? '删除需授权' : '删除')
    await userEvent.keyboard('{Enter}{Space}')
    await userEvent.click(disabled, { force: true })

    // 子菜单与父项同名，标题不占导航位置，取消时逐级交还焦点。
    await userEvent.keyboard('{ArrowUp}{ArrowRight}')
    const branch = activeItem(root)
    const share = await focusedMenu(branch)
    await expect.element(branch).toHaveAccessibleName('分享')
    await expect.element(share).toHaveAccessibleName('分享')
    /** 行内容有多个节点时，箭头也应留在名称右侧的同一行。 */
    const label = page.elementLocator(branch).getByText('分享', { exact: true }).element().getBoundingClientRect()
    const arrow = branch.querySelector('[aria-hidden=true]')!.getBoundingClientRect()
    expect(arrow.top).toBeLessThan(label.bottom)
    expect(arrow.bottom).toBeGreaterThan(label.top)
    expect(arrow.left).toBeGreaterThanOrEqual(label.right)
    expect(document.querySelectorAll('[role=menu]')).toHaveLength(2)
    expect(root.matches(':popover-open')).toBe(true)
    expect(rows(root)).toHaveLength(3)
    expect(rows(share)).toHaveLength(2)
    expect(share.textContent?.includes('分享')).toBe('renderCard' in props)
    expect(activeItem(share).textContent).toBe('复制链接')
    await userEvent.keyboard('{Escape}')
    await expect.element(root).toHaveFocus()
    expect(activeItem(root)).toBe(branch)
    expect(branch.ariaExpanded).toBe('false')
    await userEvent.keyboard('{Escape}')
    await expect.element(trigger).toHaveFocus()
    expect(selected).not.toHaveBeenCalled()

    // 三种激活方式各执行一个动作，最后一个动作接管焦点。
    await userEvent.click(trigger)
    expect(activeItem(root).textContent).toBe('创建副本')
    await userEvent.click(branch)
    await page.getByText('复制链接', { exact: true }).click()
    await expect.element(trigger).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}{ArrowDown}{Enter}')
    await expect.element(trigger).toHaveFocus()
    selected.mockImplementation(() => input.focus())
    await userEvent.keyboard('{ArrowDown}{Space}')
    await expect.poll(() => document.querySelector('[role=menu]:popover-open')).toBeNull()
    expect(document.activeElement).toBe(input)
    expect(selected.mock.calls).toEqual([['链接'], ['邮件'], ['副本']])

    // 从根层和子层离开后都能继续浏览和输入。
    await userEvent.click(trigger)
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    await expect.element(trigger).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowRight}{Tab}')
    await expect.element(input).toHaveFocus()
    await userEvent.click(trigger)
    await userEvent.click(input)
    await userEvent.keyboard('abc')
    expect(input.value).toBe('abc')
    expect(trigger.ariaExpanded).toBe('false')
    expect(selected).toHaveBeenCalledTimes(3)
  })
}

test('同名项按 ID 分发，重排改名不丢位置，撤权和替换回调立即生效', async () => {
  /** 同名且标识的文本表示相同，动作仍须分开。 */
  const selected = vi.fn()
  const first = { id: 0, label: '复制', onSelect: () => selected('文档') }
  const second = { id: 0n, label: '复制', onSelect: () => selected('图片') }
  const items = createState<MenuItem[]>([first, second])
  const { trigger } = mountMenu(() => <Menu label="文件操作" items={items} />)
  await userEvent.click(trigger)
  await userEvent.keyboard('{Enter}')
  await expect.element(trigger).toHaveFocus()
  await userEvent.keyboard('{ArrowUp}{Space}')
  await expect.element(trigger).toHaveFocus()
  expect(selected.mock.calls).toEqual([['文档'], ['图片']])

  await userEvent.keyboard('{ArrowDown}')
  const body = await focusedMenu(trigger)
  const renamed = { ...first, label: '复制文档', onSelect: () => selected('新文档') }
  items.set([second, { ...renamed, disabled: true }])
  flush()
  expect(rows(body).map(row => row.textContent)).toEqual(['复制', '复制文档'])
  expect(activeItem(body).textContent).toBe('复制文档')
  expect(activeItem(body).ariaDisabled).toBe('true')
  await userEvent.keyboard('{Enter}')
  await userEvent.click(activeItem(body), { force: true })
  expect(selected).toHaveBeenCalledTimes(2)

  items.set([second, renamed])
  flush()
  expect(activeItem(body).ariaDisabled).toBe('false')
  await userEvent.keyboard('{Enter}')
  expect(selected.mock.calls).toEqual([['文档'], ['图片'], ['新文档']])
})

test('已展开的分支改名后更新标题并保留子层位置，撤权后不能继续操作', async () => {
  /** 父子层分别使用相同标识，不能把子层的操作交给父项。 */
  const selected = vi.fn()
  const copy = { id: 'copy', label: '创建副本', onSelect: () => selected('副本') }
  const link = { id: 'copy', label: '复制链接', onSelect: () => selected('旧链接') }
  const email = { label: '发送邮件', onSelect: () => selected('邮件') }
  const share = { id: 'share', label: '分享', items: [email, link] }
  const items = createState<MenuItem[]>([copy, share])
  const { trigger } = mountMenu(() => <Menu label="更多操作" items={items} {...custom} />)
  await userEvent.click(trigger)
  const root = await focusedMenu(trigger)
  await userEvent.keyboard('{ArrowDown}{ArrowRight}{ArrowDown}')
  const child = await focusedMenu(activeItem(root))
  expect(activeItem(child).textContent).toBe('复制链接')

  /** 替换整棵树，旧标识同时带来新的位置、文案和回调。 */
  const updated = {
    ...share, label: '共享',
    items: [{ ...link, label: '复制短链', onSelect: () => selected('短链') }, email],
  }
  items.set([updated, copy])
  flush()
  await expect.element(child).toHaveFocus()
  await expect.element(child).toHaveAccessibleName('共享')
  expect(child.textContent).toContain('共享')
  expect(activeItem(child).textContent).toBe('复制短链')
  await userEvent.keyboard('{Enter}')
  await expect.element(trigger).toHaveFocus()
  expect(selected.mock.calls).toEqual([['短链']])

  await userEvent.keyboard('{ArrowDown}{ArrowRight}')
  await expect.element(child).toHaveFocus()
  items.set([{ ...updated, disabled: true }, copy])
  await expect.element(root).toHaveFocus()
  const disabled = activeItem(root)
  expect(disabled.ariaDisabled).toBe('true')
  await userEvent.keyboard('{ArrowRight}{Enter}{Space}')
  await userEvent.click(disabled, { force: true })
  expect(disabled.ariaExpanded).toBe('false')
  expect(selected.mock.calls).toEqual([['短链']])
})

test('窄屏仍可进入子层，清空后分支禁用，撤下已展开的分支回到首项', async () => {
  await page.viewport(360, 720)
  onTestFinished(() => page.viewport(1024, 768))
  const selected = vi.fn()
  const rename = { label: '重命名', onSelect: () => selected('重命名') }
  const archive = { label: '归档', items: [{ label: '今年', onSelect: () => selected('旧归档') }] }
  const items = createState<MenuItem[]>([rename, archive])
  const { trigger } = mountMenu(() => <Menu label="文档操作" items={items} />)
  await userEvent.click(trigger)
  const root = await focusedMenu(trigger)
  await userEvent.keyboard('{ArrowDown}{ArrowRight}')
  const child = await focusedMenu(activeItem(root))
  const item = activeItem(child)
  expect(item.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth)
  expect(item.getBoundingClientRect().left).toBeGreaterThanOrEqual(0)
  items.set([rename, { ...archive, items: [] }])
  await expect.element(root).toHaveFocus()
  expect(activeItem(root).ariaDisabled).toBe('true')
  expect(child.hasAttribute('aria-activedescendant')).toBe(false)
  await userEvent.keyboard('{ArrowRight}')
  expect(activeItem(root).ariaExpanded).toBe('false')

  items.set([rename, archive])
  flush()
  await userEvent.keyboard('{ArrowRight}')
  const restored = await focusedMenu(activeItem(root))
  const oldItem = activeItem(restored)
  items.set([rename])
  await expect.element(root).toHaveFocus()
  expect(activeItem(root).textContent).toBe('重命名')
  expect(restored.isConnected).toBe(false)
  oldItem.click()
  await userEvent.keyboard('{Enter}')
  expect(selected.mock.calls).toEqual([['重命名']])
})

test('展开的分支可原位改为叶项', async () => {
  /** 只允许执行当前归档方式。 */
  const selected = vi.fn()
  const items = createState<MenuItem[]>([
    { label: '归档', items: [{ label: '今年', onSelect: () => selected('旧归档') }] },
  ])
  const { trigger } = mountMenu(() => <Menu label="文档操作" items={items} />)
  await userEvent.click(trigger)
  const root = await focusedMenu(trigger)
  await userEvent.keyboard('{ArrowRight}')
  await focusedMenu(activeItem(root))
  items.set([{ label: '归档', onSelect: () => selected('直接归档') }])
  await expect.element(root).toHaveFocus()
  expect(activeItem(root).ariaHasPopup).toBeNull()
  await userEvent.keyboard('{Enter}')
  expect(selected.mock.calls).toEqual([['直接归档']])
})

test('根列表清空后禁用定制入口，恢复后只执行新命令', async () => {
  /** 同一标识恢复后指向新动作。 */
  const selected = vi.fn()
  const items = createState<MenuItem[]>([{ label: '归档', onSelect: () => selected('旧归档') }])
  const { trigger } = mountMenu(() => <Menu
    label="文档操作" items={items} renderTrigger={custom.renderTrigger} htmlProps={{ title: '文档' }}
  />)
  expect(trigger.title).toBe('文档')
  await userEvent.click(trigger)
  const root = await focusedMenu(trigger)
  expect(document.querySelectorAll('[title=文档]')).toHaveLength(1)
  items.set([])
  await expect.element(trigger).toBeDisabled()
  expect(root.hasAttribute('aria-activedescendant')).toBe(false)
  expect(document.querySelector('[role=menu]:popover-open')).toBeNull()
  items.set([{ label: '归档', onSelect: () => selected('新归档') }])
  await userEvent.click(trigger)
  expect(activeItem(root).textContent).toBe('归档')
  await userEvent.keyboard('{Enter}')
  expect(selected.mock.calls).toEqual([['新归档']])
})
