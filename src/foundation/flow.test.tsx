// @vitest-environment jsdom
/** 来源在渲染边界解包，条目身份、条件子项和清理由原生运行时维持。 */
import { expect, expectTypeOf, test } from 'vitest'
import type { Accessor } from 'solid-js'
import { createState, createRoot, flush, For, Loading, onCleanup, render, Show, val, type Source } from './index'

type Row = { id: number; label: string }

test('列表 Source 更新保留条目身份和索引，移除与卸载清理原作用域', () => {
  const first = { id: 1, label: '甲' }
  const second = { id: 2, label: '乙' }
  const scope = createRoot(dispose => ({ items: createState([first, second]), dispose }))
  const cleaned: number[] = []
  const host = document.createElement('main')
  const stop = render(() => (
    <For each={scope.items} fallback={<p>空列表</p>}>
      {(item, index) => {
        expectTypeOf(item).toEqualTypeOf<Row>()
        expectTypeOf(index).toEqualTypeOf<Accessor<number>>()
        onCleanup(() => cleaned.push(item.id))
        return <span>{item.label}{index()}</span>
      }}
    </For>
  ), host)
  try {
    expect(host.textContent).toBe('甲0乙1')
    const original = [...host.querySelectorAll('span')]
    scope.items.set([second, first])
    flush()
    expect(host.querySelectorAll('span')[0]).toBe(original[1])
    expect(host.querySelectorAll('span')[1]).toBe(original[0])
    expect(host.textContent).toBe('乙0甲1')
    scope.items.set([first])
    flush()
    expect(cleaned).toEqual([2])
    scope.items.set([])
    flush()
    expect(host.textContent).toBe('空列表')
    expect(cleaned).toEqual([2, 1])
    scope.items.set([first])
    flush()
  } finally {
    stop()
    scope.dispose()
  }
  expect(cleaned).toEqual([2, 1, 1])
})

test('索引与自定义键模式保留原生参数类型，普通数组也可直接渲染', () => {
  const first = { id: 1, label: '甲' }
  const scope = createRoot(dispose => ({ items: createState<readonly Row[]>([first]), dispose }))
  const host = document.createElement('main')
  const stop = render(() => (
    <>
      <section data-index>
        <For each={scope.items} keyed={false}>{(item, index) => {
          expectTypeOf(item).toEqualTypeOf<Accessor<Row>>()
          expectTypeOf(index).toEqualTypeOf<number>()
          return <span>{item().label}{index}</span>
        }}</For>
      </section>
      <section data-key>
        <For each={scope.items} keyed={item => item.id}>{(item, index) => {
          expectTypeOf(item).toEqualTypeOf<Accessor<Row>>()
          expectTypeOf(index).toEqualTypeOf<Accessor<number>>()
          return <span>{item().label}{index()}</span>
        }}</For>
      </section>
      <For each={['普通值']}>{item => <p>{item}</p>}</For>
    </>
  ), host)
  try {
    const indexNode = host.querySelector('[data-index] span')
    const keyedNode = host.querySelector('[data-key] span')
    scope.items.set([{ id: 1, label: '更新' }])
    flush()
    expect(host.querySelector('[data-index] span')).toBe(indexNode)
    expect(host.querySelector('[data-key] span')).toBe(keyedNode)
    expect(indexNode?.textContent).toBe('更新0')
    expect(keyedNode?.textContent).toBe('更新0')
    expect(host.querySelector('p')?.textContent).toBe('普通值')
  } finally {
    stop()
    scope.dispose()
  }
})

test('条件 Source 传递完成值，默认分支复用子项而 keyed 分支随值换身份', () => {
  const promiseChildren = (when: Promise<Row>) => <>
    <Show when={when} keyed>{item => {
      expectTypeOf(item).toEqualTypeOf<Row>()
      return <span>{item.label}</span>
    }}</Show>
    <Show when={when}>{item => {
      expectTypeOf(item).toEqualTypeOf<Accessor<Row>>()
      return <span>{item().label}</span>
    }}</Show>
  </>
  expectTypeOf(promiseChildren).parameter(0).toEqualTypeOf<Promise<Row>>()
  const sourceChildren = (when: Source<Row | undefined>) => <Show when={when} keyed>{item => {
    expectTypeOf(item).toEqualTypeOf<Row>()
    return <span>{item.label}</span>
  }}</Show>
  expectTypeOf(sourceChildren).parameter(0).toEqualTypeOf<Source<Row | undefined>>()
  const scope = createRoot(dispose => ({ value: createState<Row | undefined>(undefined), dispose }))
  const host = document.createElement('main')
  let ordinaryMounts = 0
  let keyedMounts = 0
  let keyedCleanups = 0
  const stop = render(() => (
    <>
      <section data-ordinary><Show when={scope.value} fallback={<p>缺值</p>}>{item => {
        expectTypeOf(item).toEqualTypeOf<Accessor<Row>>()
        ordinaryMounts++
        return <span>{item().label}</span>
      }}</Show></section>
      <section data-keyed><Show when={scope.value} keyed>{item => {
        expectTypeOf(item).toEqualTypeOf<Row>()
        keyedMounts++
        onCleanup(() => keyedCleanups++)
        return <span>{item.label}</span>
      }}</Show></section>
    </>
  ), host)
  try {
    expect(host.querySelector('[data-ordinary]')?.textContent).toBe('缺值')
    expect(ordinaryMounts).toBe(0)
    expect(keyedMounts).toBe(0)
    scope.value.set({ id: 1, label: '甲' })
    flush()
    const ordinary = host.querySelector('[data-ordinary] span')
    const keyed = host.querySelector('[data-keyed] span')
    scope.value.set({ id: 2, label: '乙' })
    flush()
    expect(host.querySelector('[data-ordinary] span')).toBe(ordinary)
    expect(host.querySelector('[data-keyed] span')).not.toBe(keyed)
    expect(host.querySelector('[data-ordinary]')?.textContent).toBe('乙')
    expect(ordinaryMounts).toBe(1)
    expect(keyedMounts).toBe(2)
    expect(keyedCleanups).toBe(1)
  } finally {
    stop()
    scope.dispose()
  }
  expect(keyedCleanups).toBe(2)
})

test('来源容器切换后只跟随新条件，冻结 props 的 false 不被误作容器真值', () => {
  const scope = createRoot(dispose => {
    const first = createState(false)
    const second = createState(true)
    return { first, second, selected: createState({ current: first }), dispose }
  })
  const host = document.createElement('main')
  const stop = render(() => (
    <>
      <section data-switch><Show when={val(scope.selected).current} fallback={<p>关闭</p>}><span>开启</span></Show></section>
      {Show(Object.freeze({ when: scope.first, children: '不应显示', fallback: '冻结关闭' }))}
    </>
  ), host)
  try {
    expect(host.textContent).toBe('关闭冻结关闭')
    scope.selected.set({ current: scope.second })
    flush()
    expect(host.querySelector('[data-switch]')?.textContent).toBe('开启')
    scope.first.set(true)
    scope.second.set(false)
    flush()
    expect(host.querySelector('[data-switch]')?.textContent).toBe('关闭')
  } finally {
    stop()
    scope.dispose()
  }
})

test('Promise 与未就绪 State 交给 Loading 等待，完成后继续跟随 State 更新', async () => {
  const rowsRequest = Promise.withResolvers<Row[]>()
  const visibleRequest = Promise.withResolvers<boolean>()
  const scope = createRoot(dispose => ({ rows: createState(rowsRequest.promise), visible: createState(visibleRequest.promise), dispose }))
  const host = document.createElement('main')
  const stop = render(() => (
    <Loading fallback={<p>等待</p>}>
      <For each={scope.rows}>{item => <span>{item.label}</span>}</For>
      <For each={rowsRequest.promise}>{item => <span>{item.label}</span>}</For>
      <Show when={scope.visible} fallback={<p>隐藏</p>}><b>显示</b></Show>
    </Loading>
  ), host)
  try {
    expect(host.textContent).toBe('等待')
    rowsRequest.resolve([{ id: 1, label: '甲' }])
    visibleRequest.resolve(false)
    await expect.poll(() => host.textContent).toBe('甲甲隐藏')
    scope.rows.set([{ id: 2, label: '乙' }])
    scope.visible.set(true)
    flush()
    expect(host.textContent).toBe('乙甲显示')
  } finally {
    stop()
    scope.dispose()
  }
})
