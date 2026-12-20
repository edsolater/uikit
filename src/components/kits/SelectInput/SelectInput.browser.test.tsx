/** 可搜索选择使用真实输入与键盘交互。 */
import { expect, test, vi } from 'vitest'
import '@/css/uikit-root.css'
import { page, userEvent } from 'vitest/browser'
import { render } from '@solidjs/web'
import { createState, flush, val } from '@/foundation'
import { Field } from '../Field/Field'
import { Label } from '../Label/Label'
import { SelectInput } from './SelectInput'
import { cssRoot } from '@/style-system'

test('候选列表、说明与分页的滚轮不带动页面，选项保留可点击指针', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  host.style.minBlockSize = '300vh'
  const outside = host.appendChild(document.createElement('div'))
  outside.style.cssText = 'width:200px;height:40px'
  const target = host.appendChild(document.createElement('div'))
  // 固定选择器，让滚轮能够命中候选区域，并单独观察页面是否被带动。
  target.style.cssText = 'position:fixed;inset-block-start:48px;inset-inline:0'
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const options = Array.from({ length: 60 }, (_, index) => ({
    value: String(index),
    label: `候选 ${index}`,
  }))
  const dispose = render(() => <SelectInput
    value="候选"
    options={options}
    message="搜索结果仅供参考"
    pagination={{ page: 1, pageSize: 60, total: 120, onPageChange: () => {} }}
    onSelect={() => {}}
  />, target)
  try {
    const nextScrollEnd = () => new Promise<void>(resolve => {
      document.addEventListener('scrollend', () => resolve(), { once: true })
    })
    if (window.scrollY !== 0) {
      const reset = nextScrollEnd()
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
      await reset
    }
    await userEvent.click(page.getByRole('combobox'))
    const popup = target.querySelector<HTMLElement>('.SelectInput-options')!
    await expect.poll(() => popup.matches(':popover-open')).toBe(true)
    // 用候选区外的真实滚轮确认页面可以滚动，再把滚动结果作为基线。
    const scrolled = nextScrollEnd()
    await userEvent.wheel(outside, { delta: { y: 300 } })
    await scrolled
    const pageScroll = window.scrollY
    expect(pageScroll).toBeGreaterThan(0)
    const list = target.querySelector<HTMLElement>('.SelectInput-list')!
    const message = target.querySelector<HTMLElement>('.SelectInput-message')!
    const pagination = target.querySelector<HTMLElement>('[aria-label="候选分页"]')!
    const lastOption = list.querySelector<HTMLElement>('.SelectInput-option:last-child')!
    await expect.poll(() => list.scrollHeight > list.clientHeight).toBe(true)
    list.scrollTop = list.scrollHeight
    await userEvent.wheel(lastOption, { delta: { y: 300 } })
    // 真实滚轮由浏览器合成线程处理；等待其完成，不能在默认滚动前就断言位置。
    await new Promise(resolve => setTimeout(resolve, 250))
    expect(window.scrollY).toBe(pageScroll)
    expect(list.scrollTop + list.clientHeight).toBeGreaterThanOrEqual(list.scrollHeight - 1)
    expect(getComputedStyle(lastOption).cursor).toBe('pointer')
    for (const region of [message, pagination]) {
      expect(list.contains(region)).toBe(false)
      await userEvent.wheel(region, { delta: { y: 300 } })
      await new Promise(resolve => setTimeout(resolve, 250))
      expect(window.scrollY).toBe(pageScroll)
    }
  } finally {
    dispose()
    host.remove()
    style.remove()
    window.scrollTo(0, 0)
  }
})

test('选择器内容填满触发区，候选宽度跟随各自锚点并受视口限制', async () => {
  await page.viewport(1800, 900)
  /** 测试容器。 */
  const host = document.body.appendChild(document.createElement('main'))
  /** 样式宿主。 */
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  /** 选择记录。 */
  const selected = vi.fn()
  /** 共用候选。 */
  const options = [
    { value: 'one', label: '第一项' },
    { value: 'two', label: '第二项' },
  ]
  /** 不同宽度的独立实例。 */
  const dispose = render(
    () => (
      <>
        <div style={{ width: '220px' }}>
          <SelectInput value="短选项" searchable={false} options={options} onSelect={selected} />
        </div>
        <div style={{ width: '440px' }}>
          <SelectInput value="较宽的选择器" options={options} onSelect={selected} />
        </div>
        <div style={{ width: '1500px' }}>
          <SelectInput value="超过旧限制" options={options} onSelect={selected} />
        </div>
        <div style={{ width: '120vw' }}>
          <SelectInput value="超宽" options={options} onSelect={selected} />
        </div>
        <div style={{ width: '320px' }}>
          <SelectInput value="窄屏" options={options} onSelect={selected} />
        </div>
      </>
    ),
    host,
  )
  try {
    /** 各实例的触发区。 */
    const triggers = [...host.querySelectorAll<HTMLElement>('.SelectInput')]
    /** 各实例的输入区。 */
    const inputs = [...host.querySelectorAll<HTMLInputElement>('.SelectInput-input')]
    /** 各实例的浮层。 */
    const popups = [...host.querySelectorAll<HTMLElement>('.SelectInput-options')]
    for (let i = 0; i < 3; i++) {
      /** 当前触发区。 */
      const trigger = triggers[i]!.getBoundingClientRect()
      /** 当前输入区。 */
      const input = inputs[i]!.getBoundingClientRect()
      /** 当前箭头。 */
      const arrow = triggers[i]!.querySelector<HTMLElement>('[aria-hidden="true"]')!.getBoundingClientRect()
      expect(input.right).toBeLessThanOrEqual(arrow.left)
      expect(trigger.right - arrow.right).toBeLessThan(30)
      await userEvent.click(inputs[i]!)
      expect(getComputedStyle(triggers[i]!).outlineStyle).toBe('solid')
      expect(getComputedStyle(triggers[i]!).outlineOffset).toBe('2px')
      expect(getComputedStyle(triggers[i]!).boxShadow).toBe('none')
      // 此处在全量运行时曾超时，当时输入框已聚焦，候选浮层仍未打开。
      await expect.poll(() => popups[i]!.matches(':popover-open')).toBe(true)
      /** 当前浮层。 */
      const popup = popups[i]!.getBoundingClientRect()
      expect(Math.abs(popup.width - trigger.width)).toBeLessThan(1)
      expect(Math.abs((popup.left + popup.right - trigger.left - trigger.right) / 2)).toBeLessThan(4)
      await userEvent.keyboard('{ArrowDown}{Enter}')
      expect(selected).toHaveBeenLastCalledWith(options[1])
    }
    await page.viewport(360, 700)
    await userEvent.click(inputs[3]!)
    await expect.poll(() => popups[3]!.matches(':popover-open')).toBe(true)
    /** 超出视口的浮层宽度。 */
    const narrowPopup = popups[3]!.getBoundingClientRect()
    expect(narrowPopup.width).toBeLessThanOrEqual(window.innerWidth - 15)
    await userEvent.keyboard('{Escape}')
    await expect.poll(() => popups[3]!.matches(':popover-open')).toBe(false)
    window.scrollTo(0, 0)
    await userEvent.click(inputs[4]!)
    await expect.poll(() => popups[4]!.matches(':popover-open')).toBe(true)
    /** 正常窄屏内的触发区。 */
    const narrowTrigger = triggers[4]!.getBoundingClientRect()
    /** 正常窄屏内的浮层。 */
    const visiblePopup = popups[4]!.getBoundingClientRect()
    expect(Math.abs(visiblePopup.width - narrowTrigger.width)).toBeLessThan(1)
    expect(
      Math.abs((visiblePopup.left + visiblePopup.right - narrowTrigger.left - narrowTrigger.right) / 2),
    ).toBeLessThan(4)
    expect(visiblePopup.left).toBeGreaterThanOrEqual(0)
    expect(visiblePopup.right).toBeLessThanOrEqual(window.innerWidth)
  } finally {
    dispose()
    host.remove()
    style.remove()
    await page.viewport(1024, 768)
  }
})

test('浏览器未交付空闲回调时，点击仍打开候选，Enter 仍提交并关闭', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const option = { value: 'one', label: '第一项' }
  const selected = vi.fn()
  const dispose = render(() => <SelectInput value="" options={[option]} onSelect={selected} />, host)
  const idle = vi.spyOn(window, 'requestIdleCallback').mockReturnValue(1)
  try {
    const input = host.querySelector<HTMLInputElement>('input')!
    const popup = host.querySelector<HTMLElement>('.SelectInput-options')!
    await userEvent.click(input)
    await expect.poll(() => popup.matches(':popover-open')).toBe(true)
    await expect.poll(() => input.getAttribute('aria-expanded')).toBe('true')
    await userEvent.keyboard('{Enter}')
    expect(selected).toHaveBeenCalledExactlyOnceWith(option)
    await expect.poll(() => popup.matches(':popover-open')).toBe(false)
  } finally {
    idle.mockRestore()
    dispose()
    host.remove()
    style.remove()
  }
})

test('点击展开、键盘选择和取消草稿，并限制标签数量', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const value = createState('甲'),
    queries: string[] = []
  const dispose = render(
    () => (
      <Field>
        <Label>事件名</Label>
        <SelectInput
          value={value}
          tags={['一', '二', '三', '四'].map((label, index) => ({
            label,
            tooltip: (
              <>
                <strong>归属</strong>
                <span>{`条件${index}`}</span>
              </>
            ),
          }))}
          options={[
            { value: 'b', label: '乙' },
            { value: 'c', label: '丙' },
          ]}
          onQuery={query => queries.push(query)}
          onSelect={option => value.set(option.label)}
        />
      </Field>
    ),
    host,
  )
  try {
    const input = host.querySelector<HTMLInputElement>('input')!,
      label = host.querySelector('label')!
    expect(label.htmlFor).toBe(input.id)
    expect(host.querySelectorAll('.SelectInput-tag')).toHaveLength(3)
    await userEvent.hover(host.querySelector('.SelectInput-tag')!)
    await expect.poll(() => host.querySelector('[role=tooltip]')?.textContent).toBe('归属条件0')
    expect(host.querySelector('[role=tooltip] strong')?.textContent).toBe('归属')
    expect(host.querySelector('[role=tooltip] span')?.textContent).toBe('条件0')
    await userEvent.click(host.querySelector('.SelectInput-tag')!)
    await expect.poll(() => host.querySelector('.SelectInput-options')!.matches(':popover-open')).toBe(true)
    expect(document.activeElement).toBe(input)
    expect(queries).toEqual([''])
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(val(value)).toBe('丙')
    await userEvent.click(input)
    await userEvent.keyboard('x')
    expect(host.querySelectorAll('.SelectInput-tag')).toHaveLength(0)
    await userEvent.keyboard('{Escape}')
    expect(input.value).toBe('丙')
    expect(host.querySelectorAll('.SelectInput-tag')).toHaveLength(3)
    await userEvent.unhover(input)
    value.set('外部更新')
    await expect.poll(() => input.value).toBe('外部更新')
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})

test('候选缩短后活动项仍指向现有选项，Enter选择同一项，空列表不声明活动项', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  const options = createState([
    { value: 'one', label: '一' },
    { value: 'two', label: '二' },
    { value: 'three', label: '三' },
  ])
  const selected = vi.fn()
  const dispose = render(() => <SelectInput value="" options={options} onQuery={() => {}} onSelect={selected} />, host)
  try {
    const input = host.querySelector<HTMLInputElement>('input')!
    await userEvent.click(input)
    await expect.poll(() => host.querySelector('.SelectInput-options')!.matches(':popover-open')).toBe(true)
    expect(document.getElementById(input.getAttribute('aria-controls')!)).toBe(host.querySelector('[role=listbox]'))
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(input.getAttribute('aria-activedescendant')).toBe(host.querySelectorAll('[role=option]')[2]!.id)
    expect(document.getElementById(input.getAttribute('aria-activedescendant')!)).toBe(
      host.querySelectorAll('[role=option]')[2],
    )
    const remaining = { value: 'only', label: '仅剩' }
    options.set([remaining])
    flush()
    const current = host.querySelector('[role=option]')!
    expect(input.getAttribute('aria-activedescendant')).toBe(current.id)
    expect(document.getElementById(input.getAttribute('aria-activedescendant')!)).toBe(current)
    expect(current.getAttribute('aria-selected')).toBe('true')
    await userEvent.keyboard('{Enter}')
    expect(selected).toHaveBeenCalledExactlyOnceWith(remaining)
    options.set([])
    flush()
    expect(input.hasAttribute('aria-activedescendant')).toBe(false)
  } finally {
    dispose()
    host.remove()
    style.remove()
  }
})

test('弹层内部翻页保持打开，只读不查询且分页不提交表单，单页可隐藏或显式显示', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const page = createState(1),
    total = createState(3),
    hide = createState(true)
  const options = createState([{ value: 'a', label: '甲' }])
  const selected = vi.fn(),
    query = vi.fn(),
    submitted = vi.fn()
  const dispose = render(
    () => (
      <form
        onSubmit={event => {
          event.preventDefault()
          submitted()
        }}
      >
        <SelectInput
          value="当前选择"
          searchable={false}
          options={options}
          onQuery={query}
          onSelect={selected}
          pagination={{
            page,
            pageSize: 1,
            total,
            hideOnSinglePage: val(hide),
            onPageChange: next => {
              page.set(next)
              options.set([])
            },
          }}
        />
      </form>
    ),
    host,
  )
  try {
    const input = host.querySelector('input')!
    await userEvent.click(input)
    expect(input.readOnly).toBe(true)
    await userEvent.keyboard('x')
    expect(query).not.toHaveBeenCalled()
    expect(input.value).toBe('当前选择')
    const popup = host.querySelector('.SelectInput-options')!
    const pager = host.querySelector('[aria-label="候选分页"]')!
    expect(popup.contains(pager)).toBe(true)
    expect(host.querySelector('[role=listbox]')!.contains(pager)).toBe(false)
    await userEvent.click(pager.querySelectorAll('button')[1]!)
    expect(submitted).not.toHaveBeenCalled()
    expect(val(page)).toBe(2)
    expect(popup.matches(':popover-open')).toBe(true)
    expect(host.querySelectorAll('[role=option]')).toHaveLength(0)
    expect(input.hasAttribute('aria-activedescendant')).toBe(false)
    options.set([{ value: 'b', label: '乙' }])
    flush()
    expect(host.querySelectorAll('[role=option]')).toHaveLength(1)
    expect(input.getAttribute('aria-activedescendant')).toBe(host.querySelector('[role=option]')!.id)
    expect(document.activeElement).toBe(input)
    expect(popup.matches(':popover-open')).toBe(true)
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(selected).toHaveBeenCalledExactlyOnceWith({ value: 'b', label: '乙' })
    expect(submitted).not.toHaveBeenCalled()
    await expect.poll(() => popup.matches(':popover-open')).toBe(false)
    page.set(1)
    total.set(1)
    flush()
    expect(host.querySelector('[aria-label="候选分页"]')).toBeNull()
    hide.set(false)
    flush()
    const singlePage = host.querySelector('[aria-label="候选分页"]')!
    expect(singlePage).not.toBeNull()
    expect([...singlePage.querySelectorAll('button')].every(button => button.disabled)).toBe(true)
  } finally {
    dispose()
    host.remove()
  }
})

test('说明来源清空后移除消息区，重新有值时恢复', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const message = createState<string | undefined>()
  const dispose = render(
    () => (
      <SelectInput
        value=""
        options={[]}
        message={message}
        onSelect={() => {}}
      />
    ),
    host,
  )
  try {
    expect(host.querySelector('.SelectInput-message')).toBeNull()
    message.set('搜索结果仅供参考')
    flush()
    expect(host.querySelector('.SelectInput-message')?.textContent).toBe('搜索结果仅供参考')
    message.set(undefined)
    flush()
    expect(host.querySelector('.SelectInput-message')).toBeNull()
    message.set('再次说明')
    flush()
    expect(host.querySelector('.SelectInput-message')?.textContent).toBe('再次说明')
    message.set('')
    flush()
    expect(host.querySelector('.SelectInput-message')).toBeNull()
  } finally {
    dispose()
    host.remove()
  }
})
