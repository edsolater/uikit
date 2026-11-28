/**
 * Piv 字段更新与声明退出的 DOM 验收。
 *
 * 同时检查最终状态和实际写入，区分更新差异、共享贡献以及作用域清理。
 *
 * 确保减少重复写入时仍保留异步边界和卸载行为。
 */
import { afterEach, expect, test, vi } from 'vitest'
import { createSignal } from 'solid-js'
import { createState, Errored, flush, Loading, render, Show } from '@/foundation'
import { Piv } from '../Piv'

/** 每项测试独立持有真实宿主与退出动作。 */
let host: HTMLElement
/** 清理最后存活的组件作用域。 */
let dispose: (() => void) | undefined
afterEach(() => {
  dispose?.()
  dispose = undefined
  host?.remove()
  vi.restoreAllMocks()
})

test('style 值更新直接覆盖，清空、字段退出与卸载各自清理一次', () => {
  host = document.body.appendChild(document.createElement('main'))
  /** 字段内的值可更新或显式清空。 */
  const color = createState<string | undefined>('red')
  /** 字段本身也可以退出并再次进入。 */
  const styles = createState<{ color?: typeof color }>({ color })
  dispose = render(() => <Piv style={styles} />, host)
  /** 同一真实元素一直持有字段绑定。 */
  const element = host.firstElementChild as HTMLElement
  /** 从初始化之后观察实际 CSS 写入。 */
  const write = vi.spyOn(element.style, 'setProperty')
  /** 清理只能由空值或退出触发，不能发生在普通值覆盖之前。 */
  const remove = vi.spyOn(element.style, 'removeProperty')

  color.set('blue')
  flush()
  expect(write).toHaveBeenCalledExactlyOnceWith('color', 'blue')
  expect(remove).not.toHaveBeenCalled()
  color.set(undefined)
  flush()
  expect(remove).toHaveBeenCalledExactlyOnceWith('color')
  color.set('green')
  flush()
  remove.mockClear()
  styles.set({})
  flush()
  expect(remove).toHaveBeenCalledExactlyOnceWith('color')
  expect(element.style.color).toBe('')
  styles.set({ color })
  flush()
  expect(element.style.color).toBe('green')
  remove.mockClear()
  dispose()
  dispose = undefined
  expect(remove).toHaveBeenCalledExactlyOnceWith('color')
  expect(element.style.color).toBe('')
})

test('class 条件更新只提交差异，未变化的 token 不移除或重加', () => {
  host = document.body.appendChild(document.createElement('main'))
  /** 切换一项条件不影响同一声明中的固定名称。 */
  const active = createState(false)
  dispose = render(() => <Piv class={{ fixed: true, active }} />, host)
  /** 同一声明的固定与动态 token 位于同一元素。 */
  const element = host.firstElementChild as HTMLElement
  /** 检查实际新增，而非只看最终文本。 */
  const add = vi.spyOn(element.classList, 'add')
  /** 固定 token 在更新期间不应退出。 */
  const remove = vi.spyOn(element.classList, 'remove')
  active.set(true)
  flush()
  expect(add).toHaveBeenCalledExactlyOnceWith('active')
  expect(remove).not.toHaveBeenCalled()
  active.set(false)
  flush()
  expect(remove).toHaveBeenCalledExactlyOnceWith('active')
  expect(element.className).toBe('fixed')
  remove.mockClear()
  dispose()
  dispose = undefined
  expect(remove).toHaveBeenCalledExactlyOnceWith('fixed')
})

test('重复 token 只贡献一次，共享来源分别退出时不会提前移除或残留', () => {
  host = document.body.appendChild(document.createElement('main'))
  /** 单条声明内部的重复文字不代表多个持有者。 */
  const first = createState('shared shared fixed')
  /** 第二条声明独立持有共享 token。 */
  const second = createState<string | undefined>('shared')
  dispose = render(() => <Piv class={[first, second]} />, host)
  /** 来源变化始终落在原元素上。 */
  const element = host.firstElementChild as HTMLElement
  first.set('fixed fixed')
  flush()
  expect(element.classList.contains('shared')).toBe(true)
  second.set(undefined)
  flush()
  expect(element.className).toBe('fixed')
  first.set('fixed')
  flush()
  first.set('')
  flush()
  expect(element.className).toBe('')
})

test('等待保留已提交字段，完成后更新；错误退出与重新挂载仍完整清理', async () => {
  host = document.body.appendChild(document.createElement('main'))
  /** 异步等待和失败都由同一个真实来源触发。 */
  const [value, updateValue] = createSignal<string | Promise<string>>('red')
  /** 退出错误边界后重新创建组件，验证释放后的恢复。 */
  const mounted = createState(true)
  dispose = render(() => (
    <Show when={mounted}>
      <Errored fallback={<span data-error>失败</span>}>
        <Loading fallback={<span data-loading>等待</span>}>
          <Piv class={value()} style={{ color: value() }} />
        </Loading>
      </Errored>
    </Show>
  ), host)
  /** 等待期间即使节点被边界暂存，字段也不能提前清空。 */
  const original = host.querySelector('div')!
  /** 当前尚未完成的更新。 */
  const pending = Promise.withResolvers<string>()
  updateValue(pending.promise)
  flush()
  expect(original.className).toBe('red')
  expect(original.style.color).toBe('red')
  pending.resolve('blue')
  await expect.poll(() => original.style.color).toBe('blue')
  expect(original.className).toBe('blue')
  /** 失败后的作用域退出必须释放最后成功提交的贡献。 */
  const failed = Promise.withResolvers<string>()
  updateValue(failed.promise)
  failed.reject(new Error('读取失败'))
  await expect.poll(() => host.querySelector('[data-error]')?.textContent).toBe('失败')
  // 原生错误边界暂存旧子树，已提交字段仍保留；真正退出后再释放。
  expect(original.className).toBe('blue')
  expect(original.style.color).toBe('blue')
  mounted.set(false)
  flush()
  expect(original.className).toBe('')
  expect(original.style.color).toBe('')
  updateValue('green')
  mounted.set(true)
  flush()
  await expect.poll(() => host.querySelector('div')?.style.color).toBe('green')
  expect(host.querySelector('div')?.className).toBe('green')
})

test('等待途中卸载释放旧贡献，迟到结果不会重新写入旧节点', async () => {
  host = document.body.appendChild(document.createElement('main'))
  /** 已交付之后才开始等待。 */
  const value = createState('red')
  dispose = render(() => <Loading fallback={<span>等待</span>}><Piv class={value} style={{ color: value }} /></Loading>, host)
  /** 卸载后继续检查同一个脱离文档的节点。 */
  const element = host.querySelector('div')!
  /** 卸载时仍在途的结果。 */
  const pending = Promise.withResolvers<string>()
  value.set(pending.promise)
  flush()
  dispose()
  dispose = undefined
  expect(element.className).toBe('')
  expect(element.style.color).toBe('')
  pending.resolve('blue')
  await pending.promise
  await Promise.resolve()
  flush()
  expect(element.className).toBe('')
  expect(element.style.color).toBe('')
})
