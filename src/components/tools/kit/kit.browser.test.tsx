/**
 * 完整 Kit 声明的浏览器验证。
 *
 * 覆盖引用门控、实例身份与配置解释的来源消费。
 *
 * 测试组件与 Flex、Button 一样通过 Props 声明输入。
 */
import { afterEach, expect, expectTypeOf, test, vi } from 'vitest'
import { createContext, createState, isState, flush, onCleanup, render, Show, useContext, val } from '@/foundation'
import type { RefReceiver } from '@/capabilities/createRef'
import { Piv } from '../../Piv/Piv'
import { flexGap } from '../../kits/Flex/Flex.style'
import type { FlexStyleConfig } from '../../kits/Flex/Flex.style'
import { cssRoot } from '@/style-system'
import {
  kit,
  type KitProps,
  type KitController,
} from './kit'
import { getControllers } from './controllerRegistry'
import { componentBoundaries } from './ComponentIdentityMarker/ComponentIdentityMarker'
import type { StyleConfig } from '../styleConfig'
import { Flex } from '../../kits/Flex/Flex'
import type { FlexController } from '../../kits/Flex/Flex.prop'
import { Button } from '../../kits/Button/Button'
import { Checkbox } from '../../kits/Checkbox/Checkbox'
import { NumberInput } from '../../kits/NumberInput/NumberInput'
import type { ButtonController } from '../../kits/Button/Button.prop'
import { Input } from '../../kits/Input/Input'
import type { InputController } from '../../kits/Input/Input.prop'
import { Card } from '../../kits/Card/Card'
import { UIKitRoot } from '../../kits/UIKitRoot/UIKitRoot'
import { useController } from './controller'
import { runCommand } from './command'
import { KitContext, useKitContext } from './kitContext'
import { Grid } from '../../kits/Grid/Grid'
import type { GridController } from '../../kits/Grid/Grid.prop'
import { focusable } from '../../plugins/kits/focusable/focusable'
import { clickable } from '../../plugins/kits/clickable/clickable'
import { configPlugin } from '../../plugins/tools/configPlugin'
import {
  createInactivePlugin,
  type PluginResult,
} from '../../plugins/tools/createInactivePlugin'

type FixtureProps = KitProps<{
  $styleConfig: { $gap?: string }
  controller: FixtureController
  props: { value?: string }
}>
interface FixtureController extends KitController<{
  props: FixtureProps
}> {}
let dispose: (() => void) | undefined

afterEach(() => {
  dispose?.()
  dispose = undefined
  document.body.replaceChildren()
})

test('必填与可选回调在事件发生时读取最新函数，缺席时跳过', () => {
  const host = document.body.appendChild(document.createElement('main'))
  const first = vi.fn()
  const next = vi.fn()
  const input = createState(() => (value: string) => first(value))
  const change = createState<((value: boolean) => void) | undefined>()
  dispose = render(() => (
    <>
      <NumberInput value="2" onInput={input} />
      <Checkbox label="选项" checked={false} onChange={change} />
      <Checkbox label="未提供" checked={false} />
    </>
  ), host)
  const [editor, checkbox, missing] = host.querySelectorAll('input')
  editor.value = '3'
  editor.dispatchEvent(new Event('input', { bubbles: true }))
  checkbox.click()
  missing.click()
  expect(first).toHaveBeenCalledExactlyOnceWith('3')
  input.set(() => value => next(value))
  change.set(() => value => next(value))
  flush()
  expect(next).not.toHaveBeenCalled()
  editor.value = '4'
  editor.dispatchEvent(new Event('input', { bubbles: true }))
  checkbox.click()
  expect(next.mock.calls).toEqual([['4'], [checkbox.checked]])
  expect(first).toHaveBeenCalledTimes(1)
})

test('未消费的异步子内容不因判断 Controller 回调提前读取', () => {
  const read = vi.fn(() => new Promise<string>(() => {}))
  const child = createState(read)
  const Parent = kit<FixtureProps>(
    { name: 'Parent' },
    () => <span>尚未读取</span>,
  )
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => <Parent children={child} />, host)
  expect(read).not.toHaveBeenCalled()
  expect(host.textContent).toBe('尚未读取')
  expect(getControllers(Parent)).toHaveLength(0)
})

test('函数子内容无需ref即可取得完整实例并修改输入与业务状态', () => {
  const host = document.body.appendChild(document.createElement('main'))
  let controller!: ButtonController
  let calls = 0
  dispose = render(() => (
    <Button>{current => {
      calls++
      controller = current
      return <span>执行操作</span>
    }}</Button>
  ), host)
  expect(calls).toBe(1)
  expect(controller).toBe(getControllers(Button)[0])
  expect(typeof controller.setStatus).toBe('function')
  const button = host.querySelector('button')!
  controller.props('size').set('large')
  controller.setStatus('loading', true)
  flush()
  expect(button.getAttribute('data-size')).toBe('large')
  expect(button.getAttribute('aria-busy')).toBe('true')
  expect(button.textContent).toBe('执行操作')
  expect(calls).toBe(1)
})

test('函数子内容与ref和实例集合共享同一个Controller', () => {
  const host = document.body.appendChild(document.createElement('main'))
  const receive = vi.fn<(controller: ButtonController) => void>()
  let fromChildren!: ButtonController
  let fromContext: ButtonController | undefined
  function Descendant() {
    fromContext = useController(Button)
    expect(useKitContext(Button)?.controller).toBe(fromContext)
    return '共享实例'
  }
  dispose = render(() => (
    <Button disabled={false} ref={receive}>{controller => {
      fromChildren = controller
      return <Descendant />
    }}</Button>
  ), host)
  expect(receive).toHaveBeenCalledOnce()
  expect(receive).toHaveBeenCalledWith(fromChildren)
  expect(fromContext).toBe(fromChildren)
  expect(getControllers(Button)[0]).toBe(fromChildren)
  const original = fromChildren
  fromChildren.props('disabled').set(true)
  flush()
  expect(host.querySelector('button')!.disabled).toBe(true)
  expect(receive).toHaveBeenCalledOnce()
  expect(getControllers(Button)[0]).toBe(original)
})

test('普通后代按定义读取最近祖先，手工 payload 与应用根各自保留边界', () => {
  const host = document.body.appendChild(document.createElement('main'))
  function defineSameName() {
    const Fixture = kit<FixtureProps>(
      { name: 'SameName', $styleConfig: {} },
      props => <Piv>{props.children}</Piv>,
    )
    return Fixture
  }
  const First = defineSameName()
  const Second = defineSameName()
  /** 挂载前取得的集合应随同一组件的登记与卸载更新。 */
  const instances = getControllers(First)
  const manual = { title: '手工数据' }
  const found: Array<FixtureController | undefined> = []
  function Probe(props: { isolated?: boolean }) {
    if (props.isolated) {
      expect(useController(First)).toBeUndefined()
      expect(useController(UIKitRoot)).toBeDefined()
      expect(useController()).toBe(useController(UIKitRoot))
    } else {
      found.push(useController(First))
      expect(useController(Second)).toBeDefined()
      expect(useController()).toBe(useController(Second))
      expect(useKitContext()).toBe(useKitContext(Second))
      expect(useController()).not.toBe(useController(First))
      expect(useController(Card)).toBeDefined()
      expect(useKitContext({ target: 'SameName' })).toBe(manual)
    }
    return null
  }
  const style = host.ownerDocument.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  let outer: FixtureController | undefined
  try {
    dispose = render(() => (
      <First ref={controller => { outer = controller }}>
        <UIKitRoot>
          <Probe isolated />
          <KitContext name="SameName" payloads={manual}>
            <Card><First><Second><Probe /></Second></First></Card>
          </KitContext>
        </UIKitRoot>
      </First>
    ), host)
    expect(found).toHaveLength(1)
    expect(found[0]).toBeDefined()
    expect(found[0]).not.toBe(outer)
    expect(instances).toHaveLength(1)
    expect(getControllers(Second)).toHaveLength(0)
  } finally {
    dispose?.()
    dispose = undefined
    style.remove()
  }
  expect(instances).toHaveLength(0)
})

test('省略选填字段时核心读到稳定的 State，首次写入前完成值为 undefined', () => {
  const host = document.body.appendChild(document.createElement('main'))
  let field: FixtureProps['value']
  let controller!: FixtureController
  const Fixture = kit<FixtureProps>({ name: 'OptionalSource', $styleConfig: {} }, props => {
    field = props.value
    expect(isState(field)).toBe(true)
    expect(val(field)).toBeUndefined()
    return <Piv>{props.value}</Piv>
  })
  dispose = render(() => <Fixture ref={instance => { controller = instance }} />, host)
  controller.props('value').set('已写入')
  flush()
  expect(val(field)).toBe('已写入')
  expect(host.textContent).toBe('已写入')
})

test('已挂载输入响应从 ref 和后代 Context 晚取得的字段写入', () => {
  const host = document.body.appendChild(document.createElement('main'))
  let fromRef!: InputController
  let fromContext!: FixtureController
  const Fixture = kit<FixtureProps>(
    { name: 'LateInput', $styleConfig: {} },
    props => <Piv><Input htmlProps={{ value: props.value }} />{props.children}</Piv>,
  )
  function Probe() {
    fromContext = useController(Fixture)!
    return null
  }
  dispose = render(() => (
    <>
      <Input type="text" ref={controller => { fromRef = controller }} />
      <Fixture value="原值"><Probe /></Fixture>
    </>
  ), host)
  const [refInput, contextInput] = host.querySelectorAll('input')
  expect(refInput.type).toBe('text')
  expect(contextInput.value).toBe('原值')
  expect(getControllers(Fixture)).toHaveLength(0)
  fromRef.props('type').set('color')
  const value = fromContext.props('value')
  value.set('后写的值')
  flush()
  expect(host.querySelectorAll('input')[0]).toBe(refInput)
  expect(host.querySelectorAll('input')[1]).toBe(contextInput)
  expect(refInput.type).toBe('color')
  expect(contextInput.value).toBe('后写的值')
  expect(fromContext.props('value')).toBe(value)
})

test('未消费的普通 JSX 子内容保持惰性，未提供交付入口的实例不登记', () => {
  const host = document.body.appendChild(document.createElement('main'))
  let reads = 0
  const Unread = kit<FixtureProps>(
    { name: 'UnreadChildren' },
    () => <Piv>固定内容</Piv>,
  )
  const props = {
    get children() {
      reads++
      return <span>尚未消费</span>
    },
  }
  dispose = render(() => <Unread {...props} />, host)
  expect(reads).toBe(0)
  expect(host.textContent).toBe('固定内容')
  expect(getControllers(Unread).length).toBe(0)
})

test('函数子内容中的条件子树继承上下文并在移除和卸载时清理', () => {
  const ReadingContext = createContext('缺省')
  const visible = createState(true)
  const cleanup = vi.fn()
  function Child() {
    const label = useContext(ReadingContext)
    onCleanup(cleanup)
    return <span>{label}</span>
  }
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(() => (
    <ReadingContext value="来源上下文">
      <Button>{() => <Show when={visible}><Child /></Show>}</Button>
    </ReadingContext>
  ), host)
  expect(host.textContent).toBe('来源上下文')
  visible.set(false)
  flush()
  expect(host.textContent).toBe('')
  expect(cleanup).toHaveBeenCalledTimes(1)
  visible.set(true)
  flush()
  expect(host.textContent).toBe('来源上下文')
  dispose()
  dispose = undefined
  expect(cleanup).toHaveBeenCalledTimes(2)
})

test('空配置保留对象及Source入口，空解释对象可显式提供并可清空配置', () => {
  type Props = KitProps<{ $styleConfig: {}; controller: Controller }> & {}
  interface Controller extends KitController<{
    props: Props
  }> {}
  /**
   * 以空根解释集合接入公共配置，当前不增加具体样式字段。
   */
  const Empty = kit<Props>(
    {
      name: 'EmptyConfig',
      $styleConfig: {},
    },
    props => <Piv shadowProps={props}>{props.children}</Piv>,
  )
  const host = document.body.appendChild(document.createElement('main'))
  const config = createState<object | undefined>({})
  let controller!: Controller
  dispose = render(
    () => (
      <Empty
        $styleConfig={config}
        ref={current => {
          controller = current
        }}
      >
        内容
      </Empty>
    ),
    host,
  )
  const element = host.firstElementChild
  expect(val(controller.props('$styleConfig'))).toEqual({})
  config.set({ $futureOption: '值' })
  flush()
  expect(val(controller.props('$styleConfig'))).toEqual({ $futureOption: '值' })
  controller.props('$styleConfig').set(undefined)
  flush()
  expect(val(controller.props('$styleConfig'))).toBeUndefined()
  expect(host.firstElementChild).toBe(element)
})

test('美元样式与对象配置共用真实Flex效果，显式配置优先且受控清空不重建根', () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  try {
    const host = document.body.appendChild(document.createElement('main'))
    const direction = createState<'row' | 'column'>('column')
    const gap = createState('12px')
    const explicit = createState<FlexStyleConfig | undefined>()
    let controller!: FlexController
    const boundaries = componentBoundaries.size
    dispose = render(
      () => (
        <>
          <Flex $direction={direction} $gap={gap} $styleConfig={explicit}>
            <Flex>子内容</Flex>
          </Flex>
          <Flex
            $direction={direction}
            $gap={gap}
            $styleConfig={explicit}
            ref={next => {
              controller = next
            }}
          />
          <Flex $styleConfig={{ $direction: 'column', $gap: '12px' }} />
        </>
      ),
      host,
    )
    const roots = [...host.children] as HTMLElement[]
    /**
     * 取得方向解释实际产生的排列效果，包含方向以外的配套规则。
     */
    const read = (element: HTMLElement) => {
      const computed = getComputedStyle(element)
      return [
        computed.flexDirection,
        computed.flexWrap,
        computed.alignItems,
        computed.gap,
      ]
    }
    expect(read(roots[0]!)).toEqual(read(roots[2]!))
    expect(read(roots[1]!)).toEqual(['column', 'nowrap', 'normal', '12px'])
    expect(getComputedStyle(roots[0]!.firstElementChild!).flexDirection).toBe(
      'row',
    )
    expect(roots[0]!.getAttributeNames().some(key => key.startsWith('$'))).toBe(
      false,
    )
    expect(val(controller.props('$styleConfig'))).toHaveProperty('$direction')
    const flexBoundaries = [...componentBoundaries].slice(boundaries)
    for (const root of host.querySelectorAll('.Flex')) {
      expect(flexBoundaries.filter(boundary => boundary.start.nextElementSibling === root)
        .map(boundary => boundary.componentName))
        .toEqual(['Flex', 'Container'])
    }

    gap.set('20px')
    explicit.set({ $direction: 'row' })
    flush()
    expect(read(roots[0]!)).toEqual(['row', 'wrap', 'center', '20px'])
    expect(read(roots[1]!)).toEqual(read(roots[0]!))
    explicit.set({ $direction: undefined })
    flush()
    expect(read(roots[0]!)[0]).toBe('row')
    explicit.set(undefined)
    flush()
    expect(read(roots[0]!)[0]).toBe('column')
    direction.set('row')
    flush()
    expect(read(roots[0]!)[0]).toBe('row')
    direction.set('column')
    controller.props('$styleConfig').set({ $gap: '28px' })
    flush()
    expect(read(roots[1]!)).toEqual(['row', 'wrap', 'center', '28px'])
    controller.props('$styleConfig').set(undefined)
    flush()
    expect(read(roots[1]!)).toEqual(['row', 'wrap', 'center', '16px'])
    expect([...host.children]).toEqual(roots)
    dispose()
    dispose = undefined
    expect(componentBoundaries.size).toBe(boundaries)
  } finally {
    style.remove()
  }
})

test('美元配置沿同根声明顺序合并，真实根自己的配置优先且后代不继承', () => {
  const style = document.head.appendChild(document.createElement('style'))
  style.id = 'css-root'
  cssRoot.mount()
  try {
    /**
     * 为同一真实根提供上层间距声明，保留实际 Flex 自己的配置所有权。
     */
    const Parent = kit<FixtureProps>(
      {
        name: 'Parent',
        $styleConfig: { $gap: (value: string) => flexGap.set(value) },
      },
      props => <Flex $gap="8px">{props.children}</Flex>,
    )
    const host = document.body.appendChild(document.createElement('main'))
    dispose = render(
      () => (
        <Parent $gap="30px">
          <Flex>后代</Flex>
        </Parent>
      ),
      host,
    )
    const root = host.firstElementChild!
    expect(host.children).toHaveLength(1)
    expect(getComputedStyle(root).gap).toBe('8px')
    expect(getComputedStyle(root.firstElementChild!).gap).toBe('16px')
  } finally {
    style.remove()
  }
})

test('实例标签在受控与非受控模式中一致更新，清空后不回退定义职责', () => {
  const host = document.body.appendChild(document.createElement('main'))
  let button!: ButtonController
  let grid!: GridController
  dispose = render(
    () => (
      <>
        <Button label="保存当前内容">保存</Button>
        <Button
          label="保存当前内容"
          ref={current => {
            button = current
          }}
        >
          保存
        </Button>
        <Grid label="主要内容区域" />
        <Grid
          label="主要内容区域"
          ref={current => {
            grid = current
          }}
        />
      </>
    ),
    host,
  )
  const buttons = host.querySelectorAll('button')
  const grids = host.querySelectorAll('.Grid')
  expect(buttons[0]!.getAttribute('aria-label')).toBe('保存当前内容')
  expect(buttons[1]!.getAttribute('aria-label')).toBe('保存当前内容')
  expect(grids[0]!.getAttribute('aria-label')).toBe('主要内容区域')
  expect(grids[1]!.getAttribute('aria-label')).toBe('主要内容区域')
  button.props('label').set('另存为')
  grid.props('label').set('次要内容区域')
  flush()
  expect(buttons[1]!.getAttribute('aria-label')).toBe('另存为')
  expect(grids[1]!.getAttribute('aria-label')).toBe('次要内容区域')
  button.props('label').set(undefined)
  grid.props('label').set(undefined)
  flush()
  expect(buttons[1]!.hasAttribute('aria-label')).toBe(false)
  expect(grids[1]!.hasAttribute('aria-label')).toBe(false)
})

test('受控实例持续消费补充声明、能力和DOM引用换接，根元素不重建', () => {
  const host = document.body.appendChild(document.createElement('main'))
  const firstCleanup = vi.fn()
  const secondCleanup = vi.fn()
  const firstRef = vi.fn(() => firstCleanup)
  const secondRef = vi.fn(() => secondCleanup)
  const pluginCleanup = vi.fn()
  let controller!: FlexController
  const shadow = createState({ htmlProps: { title: '原说明' } })
  const click = vi.fn()
  const listeners = createState({ click })
  const nodeReceiver = createState(() => firstRef)
  let capability_!: PluginResult<{}>
  dispose = render(() => {
    const probe = createInactivePlugin({
      name: 'dynamic-kit-probe',
      pluginCore({ addProps }) {
        addProps({
          htmlProps: { 'data-probe': 'attached' },
          domRef: () => pluginCleanup,
        })
        return {}
      },
    })
    capability_ = configPlugin(probe)
    const plugin = createState<PluginResult<{}> | undefined>(capability_)
    return (
      <Flex
        use={plugin}
        shadowProps={shadow}
        on={listeners}
        domRef={nodeReceiver}
        ref={current => {
          controller = current
        }}
      >
        内容
      </Flex>
    )
  }, host)
  const element = host.firstElementChild as HTMLElement
  expect(element.title).toBe('原说明')
  expect(firstRef).toHaveBeenCalledOnce()

  controller.props('shadowProps').set({ htmlProps: { title: '新说明' } })
  flush()
  expect(host.firstElementChild).toBe(element)
  expect(element.title).toBe('新说明')
  expect(val(shadow).htmlProps.title).toBe('新说明')
  element.click()
  expect(click).toHaveBeenCalledOnce()
  const nextClick = vi.fn()
  listeners.set({ click: nextClick })
  flush()
  element.click()
  expect(click).toHaveBeenCalledOnce()
  expect(nextClick).toHaveBeenCalledOnce()
  controller.props('use').set(capability_)
  flush()
  expect(host.firstElementChild).toBe(element)
  expect(element.dataset.probe).toBe('attached')
  controller.props('use').set(undefined)
  flush()
  expect(element.hasAttribute('data-probe')).toBe(false)
  expect(pluginCleanup).toHaveBeenCalledOnce()

  controller.props('domRef').set(() => secondRef)
  flush()
  expect(val(nodeReceiver)).toBe(secondRef)
  expect(host.firstElementChild).toBe(element)
  expect(firstCleanup).toHaveBeenCalledOnce()
  expect(secondRef).toHaveBeenCalledOnce()
  expect(secondCleanup).not.toHaveBeenCalled()
  dispose()
  dispose = undefined
  expect(secondCleanup).toHaveBeenCalledOnce()
})

test('创建时ref门控控制，换接保留实例，迟到ref不补建，卸载退出集合', () => {
  const host = document.body.appendChild(document.createElement('main'))
  const boundaryCount = componentBoundaries.size
  const value = createState('初值')
  const cleanup = vi.fn()
  const resourceCleanup = vi.fn()
  let controller!: FixtureController
  let replacement!: FixtureController
  const receiver = createState<RefReceiver<FixtureController>>(() => next => {
    controller = next
    return cleanup
  })
  const late = createState<RefReceiver<FixtureController> | undefined>(
    undefined,
  )
  let creations = 0
  /**
   * 转交原生声明并显示业务来源，登记本实例清理。
   */
  const RenderFixture = kit<FixtureProps>(
    {
      name: 'Fixture',
      $styleConfig: { $gap: (value: string) => flexGap.set(value) },
    },
    (props, context) => {
      creations++
      context.onCleanup(resourceCleanup)
      return <Piv shadowProps={props}>{props.value}</Piv>
    },
  )
  dispose = render(
    () => (
      <>
        <RenderFixture ref={receiver} value={value} />
        <RenderFixture ref={late} value="非受控" />
      </>
    ),
    host,
  )
  expect(getControllers(RenderFixture).length).toBe(1)
  expect(componentBoundaries.size).toBe(boundaryCount + 2)
  const ref = controller.props('ref')
  expect(ref).not.toBe(receiver)
  expect(val(ref)).toBe(val(receiver))
  const write = vi.fn(() => vi.fn())
  expect(() => ref.set(write)).toThrow(TypeError)
  expect(write).not.toHaveBeenCalled()
  expect(controller.props('ref')).toBe(ref)
  expect(val(controller.props('id'))).toBeUndefined()
  controller.props('id').set('迟到身份')
  expect(val(controller.props('id'))).toBe('迟到身份')
  value.set('来源更新')
  flush()
  expect(host.firstElementChild!.textContent).toBe('来源更新')
  controller.props('value').set('指令更新')
  flush()
  expect(host.firstElementChild!.textContent).toBe('指令更新')
  receiver.set(() => next => {
    replacement = next
  })
  late.set(() => () => {
    throw new Error('迟到引用不能补建控制')
  })
  flush()
  expect(replacement).toBe(controller)
  expect(cleanup).toHaveBeenCalledTimes(1)
  expect(getControllers(RenderFixture).length).toBe(1)
  expect(creations).toBe(2)
  dispose()
  dispose = undefined
  expect(getControllers(RenderFixture).length).toBe(0)
  expect(componentBoundaries.size).toBe(boundaryCount)
  expect(resourceCleanup).toHaveBeenCalledTimes(2)
})

test('独立配置解释不要求Token，null继续交付，undefined清空不调用，核心不重建', () => {
  type MessageConfig = { $message?: string | null }
  type Props = KitProps<{
    $styleConfig: MessageConfig
    controller: Controller
  }> & {}
  interface Controller extends KitController<{
    props: Props
  }> {}
  const values: (string | null)[] = []
  const message = createState<string | null>('初值')
  const config = {
    $message: value => {
      values.push(value)
    },
  } satisfies StyleConfig<MessageConfig>
  let controller!: Controller
  let creations = 0
  /**
   * 保持固定节点，记录配置解释收到的当前输入。
   */
  const RenderInterpreter = kit<Props>(
    {
      name: 'Interpreter',
      $styleConfig: config,
    },
    props => {
      creations++
      return <Piv shadowProps={props}>配置内容</Piv>
    },
  )
  const host = document.body.appendChild(document.createElement('main'))
  dispose = render(
    () => (
      <RenderInterpreter
        $message={message}
        ref={next => {
          controller = next
        }}
      />
    ),
    host,
  )
  expect(values.at(-1)).toBe('初值')
  message.set(null)
  flush()
  expect(values.at(-1)).toBe(null)
  controller.props('$styleConfig').set({ $message: '替换' })
  flush()
  expect(values.at(-1)).toBe('替换')
  const count = values.length
  controller.props('$styleConfig').set(undefined)
  flush()
  expect(values).toHaveLength(count)
  expect((host.firstElementChild as HTMLElement).style.length).toBe(0)
  expect(creations).toBe(1)
})

/** 条目回调由组件在消费时调用，Kit 无须知道业务泛型名。 */
type ListProps<Item> = KitProps<{
  controller: ListController<Item>
  props: { each: Item[]; children: (item: Item) => string }
}>
interface ListController<Item> extends KitController<{ props: ListProps<Item> }> {}

function createTestList() {
  return kit(
    { name: 'List', controllerChildren: false },
    <Item,>(props: ListProps<Item>) => {
      function renderFirst() {
        const items = val(props.each)
        if (!items) throw new TypeError('List 缺少 each')
        return val(props.children)(items[0])
      }
      return <span>{renderFirst()}</span>
    },
  )
}

test('业务回调只收到条目，只有提供 ref 的实例登记并随卸载退出', () => {
  const List = createTestList()
  const host = document.body.appendChild(document.createElement('main'))
  const rows = [{ title: '标题' }]
  let controller!: ListController<{ title: string }>
  dispose = render(() => (
    <>
      <List each={rows}>{item => {
        expectTypeOf(item).toEqualTypeOf<{ title: string }>()
        return item.title
      }}</List>
      <List shadowProps={{ each: rows }} ref={current => {
        expectTypeOf(current).toEqualTypeOf<typeof controller>()
        controller = current
      }}>{item => item.title}</List>
    </>
  ), host)
  expect(host.textContent).toBe('标题标题')
  expect(getControllers(List).length).toBe(1)
  expect(getControllers(List)[0]).toBe(controller)
  dispose()
  dispose = undefined
  expect(getControllers(List).length).toBe(0)
})

test('通用子内容默认取得已登记的实例 Controller', () => {
  const host = document.body.appendChild(document.createElement('main'))
  const Default = kit<KitProps>(
    { name: 'Default' },
    props => <Piv>{props.children}</Piv>,
  )
  let received: unknown
  dispose = render(() => (
    <Default>{current => {
      received = current
      return '默认内容'
    }}</Default>
  ), host)
  expect(host.textContent).toBe('默认内容')
  expect(getControllers(Default)).toHaveLength(1)
  expect(received).toBe(getControllers(Default)[0])
})

function verifyListContract() {
  const List = createTestList()
  // 调用可省略工厂，提供时必须匹配条目。
  const missing = <List each={[1]} />
  // @ts-expect-error 条目不接受 Controller 的访问方式。
  const wrong = <List each={[1]}>{item => item.props('each')}</List>
  // @ts-expect-error 列表声明的工厂接收条目，不能改为接收 Controller。
  const callback = <List<number> each={[1]}>{(controller: ListController<number>) => '错误'}</List>
  // @ts-expect-error 工厂的来源仍须接受真实条目类型。
  const badFactory = <List each={[1]}>{Promise.resolve((item: string) => item)}</List>
  const asyncFactory = <List each={[1]}>{Promise.resolve((item: number) => String(item))}</List>
  void [badFactory, asyncFactory, missing, wrong, callback]
}
void verifyListContract

test('外部点击与原生事件控制当前根，子组件操作不外泄', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  let button!: ButtonController
  let field!: InputController
  let outer!: FlexController
  const click = vi.fn()
  const focus = vi.fn()
  dispose = render(() => (
    <Flex ref={value => { outer = value }}>
      <Button onClick={click} ref={value => { button = value }}>保存</Button>
      <Input on={{ focus }} ref={value => { field = value }} />
    </Flex>
  ), host)
  expect(outer.click).toBeUndefined()
  expect(outer.focus).toBeUndefined()
  button.click()
  expect(click).toHaveBeenCalledTimes(1)
  button.props('disabled').set(true)
  flush()
  button.click()
  expect(click).toHaveBeenCalledTimes(1)
  await field.focus()
  expect(document.activeElement).toBe(host.querySelector('input'))
  expect(focus).toHaveBeenCalledTimes(1)
})

test('插件后登记覆盖默认点击，逐层撤回后使用最新监听且不泄漏配置者成员', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  const first = vi.fn()
  const second = vi.fn()
  const original = vi.fn()
  const latest = vi.fn()
  const action = createInactivePlugin<{ click: () => void }, { privateValue: number }>({
    name: 'action',
    pluginCore({ addController, pluginOptions }) {
      addController({ click: pluginOptions.click })
      return { privateValue: 1 }
    },
  })
  const level = createState(2)
  let button!: ButtonController
  dispose = render(() => {
    const a_ = configPlugin(action, { click: first })
    const b_ = configPlugin(action, { click: second })
    return <UIKitRoot><Button ref={value => { button = value }} onClick={original}
      use={val(level) === 2 ? [a_.plugin, b_] : val(level) === 1 ? a_ : undefined} /></UIKitRoot>
  }, host)
  expect(button.privateValue).toBeUndefined()
  expect(button.click).toBe(second)
  await runCommand('Button.click')
  expect(second).toHaveBeenCalledTimes(1)
  button.props('onClick').set(() => latest)
  flush()
  expect(button.click).toBe(second)
  level.set(1)
  flush()
  expect(button.click).toBe(first)
  await runCommand('Button.click')
  expect(first).toHaveBeenCalledTimes(1)
  level.set(0)
  flush()
  await runCommand('Button.click')
  expect(latest).toHaveBeenCalledTimes(1)
  expect(original).not.toHaveBeenCalled()
})

test('函数 use 和嵌套插件先登记，组件后登记同名成员，业务回调保留参数', () => {
  const host = document.body.appendChild(document.createElement('main'))
  const commit = vi.fn()
  const child = createInactivePlugin({
    name: 'child',
    pluginCore({ addController }) {
      addController({ read: () => '插件', nested: () => true })
      return {}
    },
  })
  const parent = createInactivePlugin({
    name: 'parent',
    pluginCore({ addProps }) {
      addProps({ use: configPlugin(child).plugin })
      return {}
    },
  })
  type Props = KitProps<{ props: { onCommit: (text: string) => void }; controller: FixtureController }>
  const Fixture = kit<Props>({ name: 'CommitFixture' }, (props, { addController }) => {
    addController({ read: () => '组件' })
    return <Piv shadowProps={props} />
  })
  let instance!: FixtureController
  dispose = render(() => <Fixture ref={value => { instance = value }} onCommit={commit} use={() => parent()} />, host)
  instance.commit('内容')
  expect(commit).toHaveBeenCalledExactlyOnceWith('内容')
  expect(instance.nested()).toBe(true)
  expect(instance.read()).toBe('组件')
  dispose()
  dispose = undefined
  expect(instance.nested).toBeUndefined()
})

test('交互插件把真实操作登记到当前宿主，配置者仍保留状态', async () => {
  const host = document.body.appendChild(document.createElement('main'))
  let card!: FlexController
  const clicked = vi.fn()
  dispose = render(() => (
    <Flex htmlProps={{ tabIndex: 0 }} use={clickable({ onClick: clicked })} ref={value => { card = value }} />
  ), host)
  expect(await card.focus().result).toBe(true)
  expect(await card.click().result).toBe(true)
  expect(clicked).toHaveBeenCalledTimes(1)
  expect(card.pressed).toBeUndefined()
})

test('后出现的插件没有接入位置时不发布悬空操作，事件描述按当前输入撤回', () => {
  const host = document.body.appendChild(document.createElement('main'))
  const active = createState(false)
  const callback = vi.fn()
  let card!: FlexController
  dispose = render(() => {
    const focusable_ = configPlugin(focusable)
    return <Flex ref={value => { card = value }}
      on={val(active) ? undefined : { pointerup: { callback } }}
      use={val(active) ? focusable_ : undefined} />
  }, host)
  const sample = { element: host }
  card.pointerup(sample)
  expect(callback).toHaveBeenCalledExactlyOnceWith(sample)
  active.set(true)
  flush()
  expect(card.pointerup).toBeUndefined()
  expect(card.focus).toBeUndefined()
})

test('同名嵌套插件按声明位置登记，前项替换时新登记覆盖后项', () => {
  const host = document.body.appendChild(document.createElement('main'))
  const child = createInactivePlugin<{ value: string }, object>({
    name: 'inner',
    pluginCore({ addController, pluginOptions }) {
      addController({ read: () => pluginOptions.value })
      return {}
    },
  })
  const group = createInactivePlugin<{ value: string }, object>({
    name: 'group',
    pluginCore({ addProps, pluginOptions }) {
      addProps({ use: configPlugin(child, pluginOptions).plugin })
      return {}
    },
  })
  let card!: FlexController
  const changed = createState(false)
  dispose = render(() => {
    const a_ = configPlugin(group, { value: '甲' })
    const b_ = configPlugin(group, { value: '乙' })
    const c_ = configPlugin(group, { value: '丙' })
    return <Flex ref={value => { card = value }} use={[val(changed) ? c_ : a_, b_]} />
  }, host)
  expect(card.read()).toBe('乙')
  changed.set(true)
  flush()
  expect(card.read()).toBe('丙')
})
