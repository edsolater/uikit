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
  Button, Card, Input, Menu, Text, UIKitRoot, createState, flush, formatShortcut, menu, render, runCommand, settings, shortcut,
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
  expectTypeOf<{ label: string; items: MenuItem[]; shortcut: string }>().not.toExtend<MenuItem>()
})

test('菜单指令拒绝禁用项和未知项，保留当前项和焦点', async () => {
  const select = vi.fn()
  const { trigger } = mountMenu(() => (
    <Menu label="操作" items={[
      { label: '复制', onSelect: select },
      { label: '删除', disabled: true, onSelect: select },
    ]} />
  ))
  await runCommand('Menu.open')
  await expect.poll(() => trigger.ariaExpanded).toBe('true')
  const body = await focusedMenu(trigger)
  const first = activeItem(body)
  await runCommand('Menu.select', ['删除'])
  await runCommand('Menu.select', ['未知'])
  flush()
  expect(activeItem(body)).toBe(first)
  expect(document.activeElement).toBe(body)
  expect(select).not.toHaveBeenCalled()
  await runCommand('Menu.select', ['复制'])
  expect(select).toHaveBeenCalledTimes(1)
  await expect.poll(() => body.matches(':popover-open')).toBe(false)
})

test('宿主快捷键和菜单提示共用同一动作，焦点进入按钮后按键不再触发', async () => {
  const duplicate = vi.fn()
  const key = 'ctrl+alt+j'
  const { trigger } = mountMenu(() => (
    <Card use={shortcut({ key, action: duplicate })}>
      <Menu label="操作" items={[{ label: '创建副本', shortcut: key, onSelect: duplicate }]} />
    </Card>
  ))
  const card = trigger.closest<HTMLElement>('[data-plugin~="shortcut"]')!
  card.focus()
  await expect.element(card).toHaveFocus()
  const press = '{Control>}{Alt>}j{/Alt}{/Control}'
  await userEvent.keyboard(press)
  expect(duplicate).toHaveBeenCalledOnce()
  trigger.focus()
  await userEvent.keyboard(press)
  expect(duplicate).toHaveBeenCalledOnce()
  await userEvent.click(trigger)
  await page.getByText('Ctrl+Alt+J').click()
  expect(duplicate).toHaveBeenCalledTimes(2)
  await expect.element(trigger).toHaveFocus()
})

test('按键提示沿用绑定的修饰键顺序、逗号键与别名', () => {
  expect(formatShortcut('Alt+CTRL+j')).toBe('Ctrl+Alt+J')
  expect(formatShortcut('ctrl+,')).toBe('Ctrl+,')
  expect(formatShortcut('cmd+esc')).toBe(formatShortcut('win+escape'))
})

test('图标跨组对齐，改组保留展开路径，撤掉唯一图标后收回整列', async () => {
  const copy = { label: '创建副本', onSelect: vi.fn() }
  const share = { label: '分享', items: [{ label: '复制链接', onSelect: vi.fn() }] }
  const remove = { label: '删除', disabled: true, onSelect: vi.fn() }
  const items = createState<MenuItem[]>([copy, { ...share, group: '发出' }, { ...remove, icon: settings }])
  const { trigger } = mountMenu(() => <Menu label="操作" items={items} />)
  await userEvent.click(trigger)
  const root = await focusedMenu(trigger)
  const [first, branch, last] = rows(root)
  const firstRect = first.getBoundingClientRect()
  const start = page.getByText('创建副本', { exact: true }).element().getBoundingClientRect().left
  expect(page.getByText('分享', { exact: true }).element().getBoundingClientRect().left).toBe(start)
  expect(page.getByText('删除', { exact: true }).element().getBoundingClientRect().left).toBe(start)
  expect(branch.getBoundingClientRect().top).toBeGreaterThan(firstRect.bottom)
  expect(last.getBoundingClientRect().top).toBeGreaterThan(branch.getBoundingClientRect().bottom)
  await userEvent.keyboard('{ArrowDown}{ArrowRight}')
  const child = await focusedMenu(branch)
  const link = activeItem(child)
  const inset = page.getByText('复制链接', { exact: true }).element().getBoundingClientRect().left - link.getBoundingClientRect().left
  expect(inset).toBeLessThan(start - firstRect.left)
  items.set([copy, share, { ...remove, group: '管理', icon: settings }])
  flush()
  expect(rows(root)).toEqual([first, branch, last])
  expect(activeItem(root)).toBe(branch)
  await expect.element(child).toHaveFocus()
  items.set([copy, { ...share, group: '管理' }, { ...remove, group: '管理', icon: settings }])
  flush()
  expect(rows(root)).toEqual([first, branch, last])
  expect(activeItem(root)).toBe(branch)
  await expect.element(child).toHaveFocus()
  items.set([copy, share])
  flush()
  await expect.element(child).toHaveFocus()
  expect(activeItem(child)).toBe(link)
  expect(activeItem(root)).toBe(branch)
  expect(rows(root)).toEqual([first, branch])
  expect(branch.getBoundingClientRect().top).toBe(first.getBoundingClientRect().bottom)
  expect(page.getByText('分享', { exact: true }).element().getBoundingClientRect().left - branch.getBoundingClientRect().left).toBe(inset)
})

test('提示和行内留白只激活一次，卡片边缘、组间空白和未绑定的按键不执行', async () => {
  const selected = vi.fn()
  const { trigger } = mountMenu(() => <Menu label="操作" items={[
    { label: '副本', shortcut: 'ctrl+alt+j', onSelect: selected },
    { label: '设置', icon: settings, group: '管理', onSelect: selected },
  ]} />)
  await userEvent.click(trigger)
  const root = await focusedMenu(trigger)
  const [first, second] = rows(root)
  await expect.element(first).toHaveAccessibleName('副本')
  await expect.element(first).toHaveAccessibleDescription('Ctrl+Alt+J')
  const hint = page.getByText('Ctrl+Alt+J')
  const label = page.getByText('副本', { exact: true }).element().getBoundingClientRect()
  expect(hint.element().getBoundingClientRect().top).toBeLessThan(label.bottom)
  expect(hint.element().getBoundingClientRect().left).toBeGreaterThan(label.right)
  await userEvent.keyboard('{Control>}{Alt>}j{/Alt}{/Control}')
  await userEvent.click(root, { position: { x: 2, y: 2 } })
  const gap = (first.getBoundingClientRect().bottom + second.getBoundingClientRect().top) / 2
  await userEvent.click(root, { position: { x: root.clientWidth / 2, y: gap - root.getBoundingClientRect().top } })
  expect(selected).not.toHaveBeenCalled()
  await hint.click()
  await expect.element(trigger).toHaveFocus()
  expect(selected).toHaveBeenCalledOnce()
  await userEvent.click(trigger)
  await userEvent.click(first, { position: { x: 2, y: first.clientHeight / 2 } })
  expect(selected).toHaveBeenCalledTimes(2)
  await userEvent.click(trigger)
  await userEvent.click(second.querySelector('svg')!)
  expect(selected).toHaveBeenCalledTimes(3)
})

test('窄屏长名称下方显示完整提示，滚动到末项时活动行仍可见', async () => {
  await page.viewport(360, 640)
  onTestFinished(() => page.viewport(1024, 768))
  const label = '将当前旅行清单中尚未完成的事项全部保存到下一次旅行的计划中'
  const items = Array.from({ length: 24 }, (_, index) => ({ label: String(index), onSelect: vi.fn() }))
  const { trigger } = mountMenu(() => <Menu label="操作" items={[
    { label, shortcut: 'ctrl+shift+alt+j', icon: settings, onSelect: vi.fn() },
    ...items,
  ]} />)
  await userEvent.click(trigger)
  const root = await focusedMenu(trigger)
  const hint = page.getByText('Ctrl+Shift+Alt+J').element().getBoundingClientRect()
  expect(hint.top).toBeGreaterThanOrEqual(page.getByText(label).element().getBoundingClientRect().bottom)
  expect(root.scrollWidth).toBe(root.clientWidth)
  await userEvent.keyboard('{End}')
  expect(activeItem(root).textContent).toBe('23')
  expect(activeItem(root).getBoundingClientRect().bottom).toBeLessThanOrEqual(root.getBoundingClientRect().bottom)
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
