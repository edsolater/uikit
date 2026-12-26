// @vitest-environment jsdom
import { flush } from 'solid-js'
import { render } from '@solidjs/web'
import { afterEach, expect, test, vi } from 'vitest'
import { createState, onCleanup, val } from '@/foundation'
import { Piv } from '../Piv'
import { createToggle } from '@/capabilities'
import { configPlugin } from '../../plugins/tools/configPlugin'
import { createInactivePlugins } from '../../plugins/tools/createInactivePlugins'
import { createInactivePlugin } from '../../plugins/tools/createInactivePlugin'
import {
  createInternalDrag,
  findInternalDropTarget,
} from '../../plugins/kits/dragSession'
import { draggable } from '../../plugins/kits/dragAndDrop/draggable/draggable'
import { droppable } from '../../plugins/kits/dragAndDrop/droppable/droppable'

let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

test('draggable 首次声明后由 Controller 启停，节点身份保持', () => {
  const host = document.body.appendChild(document.createElement('div'))
  let control!: ReturnType<typeof draggable>['controller']
  dispose = render(() => {
    const capability_ = configPlugin(draggable, { disabled: true, payload: undefined })
    control = capability_.controller
    return <Piv use={capability_} />
  }, host)
  const element = host.firstElementChild as HTMLElement
  expect(val(control.enabled)).toBe(false)

  control.enable()
  flush()
  expect(element.getAttribute('data-plugin')).toBe('draggable')
  expect(host.firstElementChild).toBe(element)

  control.disable()
  flush()
  expect(val(control.enabled)).toBe(false)
  expect(host.firstElementChild).toBe(element)
})

test('droppable 的启停值决定同一目标能否接收', () => {
  const host = document.body.appendChild(document.createElement('div'))
  let control!: ReturnType<typeof droppable>['controller']
  dispose = render(() => {
    const capability_ = configPlugin(droppable, { disabled: true })
    control = capability_.controller
    return <Piv use={capability_} />
  }, host)
  const element = host.firstElementChild as HTMLElement
  const dragSource = document.body.appendChild(document.createElement('div'))
  const drag = createInternalDrag(dragSource, 'item')
  const pointer = new PointerEvent('pointermove', { clientX: 1, clientY: 1 })

  ;(
    document as unknown as { elementsFromPoint: () => Element[] }
  ).elementsFromPoint = () => [element]
  try {
    expect(findInternalDropTarget(drag, pointer)).toBeUndefined()
    control.enable()
    flush()
    expect(findInternalDropTarget(drag, pointer)?.target.target).toBe(element)
    control.disable()
    flush()
    expect(findInternalDropTarget(drag, pointer)).toBeUndefined()
    expect(element.getAttribute('data-plugin')).toBe('droppable')
  } finally {
    delete (document as unknown as { elementsFromPoint?: () => Element[] })
      .elementsFromPoint
  }
})

test('同一能力结果可交给多个节点，各节点接入自己的元素并在卸载时释放', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const attached: HTMLElement[] = []
  const detached: HTMLElement[] = []
  const innerCleaned: HTMLElement[] = []
  dispose = render(() => {
    const capability_ = configPlugin(createInactivePlugin({
      name: 'sharedResult',
      pluginCore({ addProps }) {
        addProps({
          domRef: el => {
            attached.push(el)
            onCleanup(() => innerCleaned.push(el))
            return () => detached.push(el)
          },
        })
        return {}
      },
    }))
    return (
      <>
        <Piv use={capability_} htmlProps={{ 'data-testid': 'first' }} />
        <Piv use={capability_} htmlProps={{ 'data-testid': 'second' }} />
      </>
    )
  }, host)
  const [first, second] = [...host.children] as HTMLElement[]
  expect(attached).toEqual([first, second])
  expect(first).not.toBe(second)
  dispose()
  dispose = undefined
  expect(innerCleaned).toEqual([first, second])
  expect(detached).toEqual([first, second])
})

test('两次构建的 Controller 状态独立，节点接入各自元素', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const attached: HTMLElement[] = []
  const build = () =>
    configPlugin(createInactivePlugin({
      name: 'independent',
      pluginCore({ addProps }) {
        const [hovered, control] = createToggle(false)
        addProps({
          domRef: el => {
            attached.push(el)
          },
        })
        return { hovered, toggle: control.toggle }
      },
    }))
  let first!: ReturnType<typeof build>['controller']
  let second!: ReturnType<typeof build>['controller']
  dispose = render(() => {
    const firstCapability_ = build()
    const secondCapability_ = build()
    first = firstCapability_.controller
    second = secondCapability_.controller
    return (
      <>
        <Piv use={firstCapability_} htmlProps={{ 'data-testid': 'first' }} />
        <Piv use={secondCapability_} htmlProps={{ 'data-testid': 'second' }} />
      </>
    )
  }, host)
  const firstElement = host.querySelector<HTMLElement>('[data-testid="first"]')!
  const secondElement = host.querySelector<HTMLElement>(
    '[data-testid="second"]',
  )!
  expect(attached).toEqual([firstElement, secondElement])
  expect(val(first.hovered)).toBe(false)
  expect(val(second.hovered)).toBe(false)
  first.toggle()
  flush()
  expect(val(first.hovered)).toBe(true)
  expect(val(second.hovered)).toBe(false)
})

test('能力结果中的 controller 不进入节点属性合并', () => {
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(() => {
    const draggable_ = configPlugin(draggable, { payload: 'shared' })
    return <Piv use={draggable_} />
  }, host)
  const element = host.firstElementChild as HTMLElement
  expect(element.hasAttribute('controller')).toBe(false)
  expect(element.getAttribute('data-plugin')).toBe('draggable')
})

test('use 消费 Plugin，原生 htmlProps.is 仍作为 HTML 属性保留', () => {
  const host = document.body.appendChild(document.createElement('div'))
  dispose = render(() => {
    const capability_ = configPlugin(createInactivePlugin({
      name: 'native-is',
      pluginCore({ addProps }) {
        addProps({ htmlProps: { title: '插件已接入' } })
        return {}
      },
    }))
    return <Piv use={capability_} htmlProps={{ is: 'native-element' }} />
  }, host)
  const element = host.firstElementChild!
  expect(element.getAttribute('title')).toBe('插件已接入')
  expect(element.getAttribute('is')).toBe('native-element')
  expect(element.hasAttribute('use')).toBe(false)
})

test('动态 use 按声明接入和释放，重复引用各执行一次，旁读更新不重接', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const enabled = createState(true)
  const incidental = createState(0)
  const events: string[] = []
  let builds = 0
  dispose = render(() => {
    const capability_ = configPlugin(createInactivePlugin({
      name: 'dynamic',
      pluginCore({ addProps }) {
        builds++
        addProps({
          domRef: () => {
            events.push(`接入${val(incidental)}`)
            onCleanup(() => events.push('内部清理'))
            return () => events.push('清理')
          },
        })
        return {}
      },
    }))
    const declaration = {
      get use() {
        return val(enabled) ? [capability_, capability_] : []
      },
    }
    return <Piv shadowProps={declaration} />
  }, host)
  expect(events).toEqual(['接入0', '接入0'])
  incidental.set(1)
  flush()
  expect(events).toHaveLength(2)
  enabled.set(false)
  flush()
  expect(events.filter(event => event === '清理')).toHaveLength(2)
  expect(events.filter(event => event === '内部清理')).toHaveLength(2)
  enabled.set(true)
  flush()
  expect(events.filter(event => event === '接入1')).toHaveLength(2)
  expect(builds).toBe(1)
  dispose()
  dispose = undefined
  expect(events.filter(event => event === '清理')).toHaveLength(4)
  expect(events.filter(event => event === '内部清理')).toHaveLength(4)
})

test('直接 use 与 Plugin 提交的嵌套 use 随来源变化', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const enabled = createState(true)
  dispose = render(() => {
    const child_ = configPlugin(createInactivePlugin({
      name: 'child',
      pluginCore({ addProps }) {
        addProps({ htmlProps: { title: '已接入' } })
        return {}
      },
    }))
    const parent_ = configPlugin(createInactivePlugin({
      name: 'parent',
      pluginCore({ addProps }) {
        addProps({
          get use() {
            return val(enabled) ? child_ : []
          },
        })
        return {}
      },
    }))
    return (
      <>
        <Piv use={val(enabled) ? child_ : []} />
        <Piv use={parent_} />
      </>
    )
  }, host)
  const identities = () => [...host.children].map(element => element.getAttribute('data-plugin')?.split(' ').sort())
  expect(identities()).toEqual([['child'], ['child', 'parent']])
  const titles = () =>
    [...host.children].map(element => element.getAttribute('title'))
  expect(titles()).toEqual(['已接入', '已接入'])
  enabled.set(false)
  flush()
  expect(titles()).toEqual(['', ''])
  expect(identities()).toEqual([undefined, ['parent']])
  enabled.set(true)
  flush()
  expect(titles()).toEqual(['已接入', '已接入'])
  expect(identities()).toEqual([['child'], ['child', 'parent']])
})

test('原样使用定义名称，重复接入只登记一次身份', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const testRole = createInactivePlugin({ name: 'testRole', pluginCore: () => ({}) })
  dispose = render(() => <Piv use={[testRole(), testRole()]} />, host)
  expect(host.firstElementChild!.getAttribute('data-plugin')).toBe('testRole')
})
test('组合角色更换访问字段仍使用定义中的 DOM 身份', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const role = { name: 'panel-trigger', pluginCore: () => ({}) }
  const group = createInactivePlugins({ trigger: role, launcher: role })
  dispose = render(() => {
    const { plugins: plugins_ } = configPlugin(group)
    return <><Piv use={plugins_.trigger} /><Piv use={plugins_.launcher} /></>
  }, host)
  expect([...host.children].map(node => node.getAttribute('data-plugin'))).toEqual([
    'panel-trigger', 'panel-trigger',
  ])
})

test('同形 Plugin 可整体替换，保留初次声明的字段和层位置', () => {
  const host = document.body.appendChild(document.createElement('div'))
  const changed = createState(false)
  dispose = render(() => {
    const original_ = configPlugin(createInactivePlugin({
      name: '初始',
      pluginCore({ addProps }) {
        addProps({ htmlProps: { title: '初始' } })
        return {}
      },
    }))
    const replacement_ = configPlugin(createInactivePlugin({
      name: '替换',
      pluginCore({ addProps }) {
        addProps({ htmlProps: { title: '替换' }, id: '迟到字段' })
        addProps({ class: '迟到来源' })
        return {}
      },
    }))
    return <Piv use={val(changed) ? replacement_ : original_} />
  }, host)
  const element = host.firstElementChild as HTMLElement
  expect(element.title).toBe('初始')
  changed.set(true)
  flush()
  expect(host.firstElementChild).toBe(element)
  expect(element.title).toBe('替换')
  expect(element.id).toBe('')
  expect(element.className).toBe('')
})
