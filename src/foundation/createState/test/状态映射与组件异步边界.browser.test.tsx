/** 统一 state 映射在真实挂载、异步边界与声明代理中的行为。 */
import { afterEach, expect, test, vi } from 'vitest'
import { createMemo } from 'solid-js'
import { createState, Errored, flush, Loading, render, state, val, type Source } from '@/foundation'
import { Button } from '@/components/kits/Button/Button'
import type { ButtonSize } from '@/components/kits/Button/Button.prop'
import { kit, kitPropDefinition, type KitComponent, type KitProps, type KitController, type KitPropDefinition } from '@/components/tools/kit'
import { createPropsDeclaration } from '@/components/tools/propsDeclaration/shadowProps'

let dispose: (() => void) | undefined
let host: HTMLElement

afterEach(() => {
  dispose?.()
  dispose = undefined
  host?.remove()
})

test.each(['直接计算', '原生计算'] as const)(
  '异步 State 经%s再次消费时，Loading 自然退出',
  async kind => {
    host = document.body.appendChild(document.createElement('main'))
    const request = Promise.withResolvers<string>()
    function Content() {
      const requestResult = state(() => request.promise)
      const read = () => val(requestResult)
      const result = createState(kind === '原生计算' ? createMemo(read) : read)
      return <span data-result>{val(result)}</span>
    }
    dispose = render(() => (
      <Errored fallback={<p>读取失败</p>}>
        <Loading fallback={<p>等待</p>}><Content /></Loading>
      </Errored>
    ), host)
    expect(host.textContent).toBe('等待')
    request.resolve('完成')
    await expect.poll(() => host.querySelector('[data-result]')?.textContent).toBe('完成')
  },
)

test('Promise 映射在 Loading 中等待完成并只运行一次 mapper', async () => {
  host = document.body.appendChild(document.createElement('main'))
  const request = Promise.withResolvers<string>()
  const mapper = vi.fn((value: string) => value + '完成')
  dispose = render(() => {
    const source = state(request.promise)
    const result = state(() => mapper(val(source)))
    return <Errored fallback={<p>失败</p>}><Loading fallback={<p>等待</p>}><span data-result>{val(result)}</span></Loading></Errored>
  }, host)
  expect(host.textContent).toBe('等待')
  expect(mapper).not.toHaveBeenCalled()
  request.resolve('请求')
  await expect.poll(() => host.querySelector('[data-result]')?.textContent).toBe('请求完成')
  expect(mapper).toHaveBeenCalledTimes(1)
})

test('计算来源的 getter 切换 State 后只跟随新来源，支持 Promise', async () => {
  host = document.body.appendChild(document.createElement('main'))
  const first = createState('初值')
  const second = createState('新来源')
  const selected = createState({ field: first })
  const props = { get value() { return val(selected).field } }
  const request = Promise.withResolvers<string>()
  dispose = render(() => {
    const source = state(() => props.value)
    const result = state(() => val(source) + '映射')
    const asynchronousSource = state(() => request.promise)
    const asynchronous = state(() => val(asynchronousSource) + '异步映射')
    return <Errored fallback={<p>失败</p>}><Loading fallback={<p>等待</p>}><span data-result>{val(result)}</span><span data-async>{val(asynchronous)}</span></Loading></Errored>
  }, host)
  request.resolve('请求')
  await expect.poll(() => host.querySelector('[data-async]')?.textContent).toBe('请求异步映射')
  expect(host.querySelector('[data-result]')?.textContent).toBe('初值映射')
  selected.set({ field: second })
  flush()
  expect(host.querySelector('[data-result]')?.textContent).toBe('新来源映射')
  first.set('旧来源变化')
  second.set('新来源变化')
  flush()
  expect(host.querySelector('[data-result]')?.textContent).toBe('新来源变化映射')
})

test('声明代理的身份探测不发出警告，mapper 只领取实际消费字段', () => {
  host = document.body.appendChild(document.createElement('main'))
  const warning = vi.spyOn(console, 'warn')
  const title = createState('标题')
  let remaining!: { title?: unknown; unused?: string }
  function Probe() {
    const props = createPropsDeclaration({ title, unused: '保留字段' }).markUsedOnRead()
    const selected = state(() => {
      /** 本次消费的来源完成值。 */
      const fields = val(props)
      return fields.title
    })
    remaining = createPropsDeclaration<{ title?: unknown; unused?: string }>({ shadowProps: props }).markUsedOnRead()
    return <span>{val(selected)}</span>
  }
  try {
    dispose = render(() => <Probe />, host)
    expect(host.textContent).toBe('标题')
    expect('title' in remaining).toBe(false)
    expect(remaining.unused).toBe('保留字段')
    title.set('更新标题')
    flush()
    expect(host.textContent).toBe('更新标题')
    expect(warning).not.toHaveBeenCalled()
  } finally {
    warning.mockRestore()
  }
})

type MappingFixtureProps = KitProps<{
  controller: MappingFixtureController
  domTag: 'button'
}> & {
  size?: Source<ButtonSize | undefined>
}
type MappingFixtureDefinition = KitPropDefinition<{ size: 'source' }>
interface MappingFixtureController extends KitController<{
  props: MappingFixtureProps
  propDefinition: MappingFixtureDefinition
}> {}
const stateFixtureDefinition: MappingFixtureDefinition = {
  ...kitPropDefinition,
  size: 'source',
}

for (const controlled of [false, true]) {
  test(`Kit ${controlled ? '受控' : '非受控'}输入通过字段派生尺寸，保留普通值、State、getter、换源及异步边界`, async () => {
    const warning = vi.spyOn(console, 'warn')
    host = document.body.appendChild(document.createElement('main'))
    const current = createState<ButtonSize | undefined>('small')
    const other = createState<ButtonSize | undefined>('small')
    const selected = createState({ size: current })
    const request = Promise.withResolvers<ButtonSize>()
    const Fixture: KitComponent<{
      props: MappingFixtureProps
      controller: MappingFixtureController
    }> = kit(
      { name: 'MappingFieldFixture', propDefinition: stateFixtureDefinition },
      props => {
        const size = state(() => props.size)
        return (
          <Button shadowProps={props} size={size}>
            字段派生
          </Button>
        )
      },
    )
    const receive = controlled ? () => undefined : undefined
    try {
      dispose = render(
        () => (
          <Errored fallback={error => <p>{String(error())}</p>}>
            <Loading fallback={<p>等待尺寸</p>}>
              <Fixture size="small" ref={receive} />
              <Fixture size={current} ref={receive} />
              <Fixture size={val(current)} ref={receive} />
              <Fixture size={val(selected).size} ref={receive} />
              <Fixture size={request.promise} ref={receive} />
            </Loading>
          </Errored>
        ),
        host,
      )
      request.resolve('large')
      await expect.poll(() => host.querySelectorAll('button').length).toBe(5)
      const buttons = [...host.querySelectorAll('button')]
      expect(buttons.map(button => button.dataset.size)).toEqual([
        'small',
        'small',
        'small',
        'small',
        'large',
      ])
      current.set('large')
      flush()
      expect(buttons.map(button => button.dataset.size)).toEqual([
        'small',
        'large',
        'large',
        'large',
        'large',
      ])
      selected.set({ size: other })
      flush()
      expect(buttons[3].dataset.size).toBe('small')
      other.set('large')
      flush()
      expect(buttons[3].dataset.size).toBe('large')
      expect(warning).not.toHaveBeenCalled()
    } finally {
      warning.mockRestore()
    }
  })
}

