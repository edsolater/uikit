/** 通过包入口验证逻辑组件关系、寻址结果和实际操作。 */
import { afterEach, expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button, Card, Checkbox, For, Show, Select, UIKitRoot, createState, flush, kit, render, runCommand, type KitProps, type JSX } from '@/index'
import { AppearanceAndStateExample } from '../../kits/Button/examples/appearance-and-state'

let dispose: (() => void) | undefined
let host: HTMLElement

function mount(content: () => JSX.Element) {
  host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => <UIKitRoot>{content()}</UIKitRoot>, host)
}

afterEach(() => {
  dispose?.()
  dispose = undefined
  host?.remove()
})

test('原 Button 示例的点击、状态操作和加载结束都能通过定义名寻址', async () => {
  mount(() => <AppearanceAndStateExample />)
  const button = host.querySelector('button')!
  const path = 'Card[0].Content.Button'
  const loading = () => button.getAttribute('aria-busy') === 'true'
  expect(loading()).toBe(false)
  const actions = host.querySelectorAll('button')
  await userEvent.click(actions[3])
  flush()
  expect(loading()).toBe(true)
  await userEvent.click(actions[4])
  flush()
  expect(loading()).toBe(false)
  await runCommand(path + '[3].click')
  flush()
  expect(loading()).toBe(true)
  await runCommand(path + '[4].click')
  flush()
  expect(loading()).toBe(false)
  await runCommand(path + '[0].setStatus', ['loading', true])
  flush()
  expect(loading()).toBe(true)
  await runCommand(path + '[0].setStatus', { args: ['loading', false] })
  flush()
  expect(loading()).toBe(false)
})

test('无 DOM 的组件按当前成员寻址，保留接收者、参数及任务结果', async () => {
  const focus = vi.fn()
  const methods = {
    focus,
    editor: {
      value: 3,
      read(this: { value: number }, input: object, list: number[]) { return [this.value, input, list] },
    },
    async load() { return '已完成' },
    fail() { throw new Error('同步异常') },
    reject() { return Promise.reject(new Error('异步异常')) },
  }
  const Model = kit<KitProps>({ name: 'Model' }, (_, { addController }) => {
    addController(methods)
    return null
  })
  mount(() => <Model />)
  const first = runCommand('Model.focus')
  const second = runCommand('Model.load')
  expect(first).not.toBe(second)
  await first
  await first.result
  expect(focus).toHaveBeenCalledTimes(1)
  expect(await second).toBe('已完成')
  const args = [{ id: 1 }, [1, 2]]
  expect(await runCommand('Model.editor.read', args)).toEqual([3, ...args])
  expect(await runCommand('Model.editor.read', { args })).toEqual([3, ...args])
  await expect(runCommand('Model.focus.click')).rejects.toThrow('click')
  await expect(runCommand('Model.editor')).rejects.toThrow('不可调用')
  await expect(runCommand('Model.toString')).rejects.toThrow('未找到')
  await expect(runCommand('Model.fail')).rejects.toThrow('同步异常')
  await expect(runCommand('Model.reject')).rejects.toThrow('异步异常')
  expect(await runCommand('missing.click').catch(() => '已捕获')).toBe('已捕获')
  expect(focus).toHaveBeenCalledTimes(1)
})

test('自身成员优先于同名子组件，最近的匹配层优先于更深的分支', async () => {
  const own = vi.fn()
  const nested = vi.fn()
  const near = vi.fn()
  const Model = kit<KitProps>({ name: 'Model' }, (props, { addController }) => {
    addController({ focus: own })
    return <>{props.children}</>
  })
  mount(() => <Model>
    <Card><Button name="focus" onClick={nested} /></Card>
    <Button onClick={near} />
  </Model>)
  await runCommand('Model.focus')
  await expect(runCommand('Model.focus.click')).rejects.toThrow('click')
  await runCommand('Model.Button.click')
  expect(own).toHaveBeenCalledTimes(1)
  expect(near).toHaveBeenCalledTimes(1)
  expect(nested).not.toHaveBeenCalled()
})

test('组件别名和 ID 按当前值匹配，移动宿主不改变组件归属', async () => {
  const alias = createState('save_1-$')
  const save = vi.fn()
  const cancel = vi.fn()
  mount(() => <Card name="user">
    <Button name={alias} id="save" onClick={save}>保存</Button>
    <Button name="Button" onClick={cancel}>取消</Button>
  </Card>)
  await runCommand('user.Button[0].click')
  await runCommand('Card.save_1-$.click')
  await runCommand('#save.click')
  await runCommand('Card.Button[1].click')
  expect(save).toHaveBeenCalledTimes(3)
  expect(cancel).toHaveBeenCalledTimes(1)
  alias.set('publish')
  flush()
  host.append(host.querySelector('button')!)
  await runCommand('Card.publish.click')
  await runCommand('Card.Button[0].click')
  expect(save).toHaveBeenCalledTimes(5)
  for (const expression of ['Card.save_1-$.click', 'card.Button.click', 'Card.Button.click', 'Card.Button[2].click',
    'Card.Button[-1].click', 'Card.按钮.click', 'Card..click', 'Card.#save.click']) {
    await expect(runCommand(expression)).rejects.toThrow(expression)
  }
  expect(cancel).toHaveBeenCalledTimes(1)
})

test('跨分支 ID 重复时拒绝执行，卸载后仍可使用零值 ID', async () => {
  const visible = createState(true)
  const first = vi.fn()
  const second = vi.fn()
  mount(() => <>
    <Card><Button id={[0, 'first']} onClick={first} /></Card>
    <Show when={visible}><Card><Button id={0} onClick={second} /></Card></Show>
  </>)
  await expect(runCommand('#0.click')).rejects.toThrow('组件不唯一')
  expect(first).not.toHaveBeenCalled()
  expect(second).not.toHaveBeenCalled()
  visible.set(false)
  flush()
  await runCommand('#0.click')
  await runCommand('#first.click')
  expect(first).toHaveBeenCalledTimes(2)
  expect(second).not.toHaveBeenCalled()
})

test('没有声明操作的组件即使能聚焦也会寻址失败，禁用按钮不通知', async () => {
  const clicked = vi.fn()
  const Field = kit<KitProps>({ name: 'Field' }, () => <input />)
  mount(() => <><Field /><Button disabled onClick={clicked} /></>)
  await expect(runCommand('Field.focus')).rejects.toThrow('focus')
  expect(document.activeElement).not.toBe(host.querySelector('input'))
  await runCommand('Button.click')
  expect(clicked).not.toHaveBeenCalled()
})

test('同名序号随列表重排、延迟分支、插入和移除更新', async () => {
  const items = createState(['a', 'b'])
  const visible = createState(false)
  const read = vi.fn()
  mount(() => <Card>
    <For each={items}>{item => <Button onClick={() => read(item)} />}</For>
    <Show when={visible}><Button onClick={() => read('分支')} /></Show>
    <Button onClick={() => read('末尾')} />
  </Card>)
  await runCommand('Card.Button[0].click')
  items.set(['b', 'a'])
  visible.set(true)
  flush()
  await runCommand('Card.Button[0].click')
  await runCommand('Card.Button[2].click')
  items.set(['c', 'b'])
  flush()
  await runCommand('Card.Button[0].click')
  await runCommand('Card.Button[3].click')
  expect(read.mock.calls.map(([value]) => value)).toEqual(['a', 'b', '分支', 'c', '末尾'])
})

test('嵌套根在访问子内容前报错，外层仍能执行', async () => {
  const child = vi.fn(() => null)
  const click = vi.fn()
  mount(() => {
    expect(() => <UIKitRoot>{child()}</UIKitRoot>).toThrow('只能挂载一个 UIKitRoot')
    return <Button onClick={click} />
  })
  expect(child).not.toHaveBeenCalled()
  await runCommand('Button.click')
  expect(click).toHaveBeenCalledTimes(1)
})

test('唯一根在挂载时检查，卸载清除旧实例，重新挂载可执行', async () => {
  const click = vi.fn()
  mount(() => <Button onClick={click} />)
  expect(() => render(() => <UIKitRoot />, document.createElement('div'))).toThrow('只能挂载一个 UIKitRoot')
  await runCommand('Button.click')
  dispose!()
  dispose = undefined
  await expect(runCommand('Button.click')).rejects.toThrow('UIKitRoot')
  mount(() => <Button onClick={click} />)
  await runCommand('Button.click')
  expect(click).toHaveBeenCalledTimes(2)
})

test('表单名称仍参与提交，标签仍可描述控件', async () => {
  mount(() => <form><Checkbox name="confirm" label="确认" checked /></form>)
  const input = host.querySelector('input')!
  expect(input.labels?.[0]?.textContent).toContain('确认')
  expect(new FormData(host.querySelector('form')!).get('confirm')).toBe('on')
  await expect(runCommand('confirm.change', [false])).rejects.toThrow('未找到')
})

test('组件选择和勾选遵循可用选项、禁用状态及通知次数', async () => {
  const changed = vi.fn()
  const selected = vi.fn()
  const disabled = createState(true)
  mount(() => <>
    <Select value="a" options={[{ value: 'a', label: '甲' }, { value: 'b', label: '乙' }]}
      onChange={selected} disabled={disabled} />
    <Checkbox label="确认" checked={false} disabled={disabled} onChange={changed} />
  </>)
  await runCommand('Checkbox.toggle')
  await runCommand('Select.select', ['b'])
  disabled.set(false)
  flush()
  await runCommand('Select.select', ['missing'])
  await runCommand('Select.select', ['a'])
  expect(changed).not.toHaveBeenCalled()
  expect(selected).not.toHaveBeenCalled()
  await runCommand('Checkbox.toggle')
  await runCommand('Select.select', ['b'])
  expect(changed).toHaveBeenCalledExactlyOnceWith(true)
  expect(selected).toHaveBeenCalledExactlyOnceWith('b')
})
