/** 验证 Piv 在真实浏览器中追踪 JSX 属性表达式，并自动读取直接传入的 State。 */
import { afterEach, expect, test, vi } from 'vitest'
import { createState, flush, render, val } from '@/foundation'
import { Piv } from '../Piv'

test('多层样式的重复键保留后层优先与 undefined 回退，来源替换后清理退出字段', () => {
  host = document.createElement('div')
  document.body.append(host)
  /** 字符串与对象共同声明同一字段，空值不会遮住较低层的有效声明。 */
  const styles = createState<Array<string | { color?: string; 'background-color'?: string }>>([
    { color: 'red' },
    'color: green; background-color: black;',
    { color: undefined },
  ])
  dispose = render(() => <Piv style={styles} />, host)
  /** 更新前后应复用同一元素并正确维护字段绑定。 */
  const element = host.firstElementChild as HTMLElement
  expect(element.style.color).toBe('green')
  expect(element.style.backgroundColor).toBe('black')

  styles.set([{ color: 'blue' }, { color: undefined, 'background-color': 'white' }])
  flush()
  expect(host.firstElementChild).toBe(element)
  expect(element.style.color).toBe('blue')
  expect(element.style.backgroundColor).toBe('white')

  styles.set([])
  flush()
  expect(element.style.color).toBe('')
  expect(element.style.backgroundColor).toBe('')
})

let dispose: (() => void) | undefined
let host: HTMLElement

afterEach(() => {
  dispose?.()
  host.remove()
})

test('JSX 属性直接表达式持续追踪依赖，更新属性和内容时保留原元素', () => {
  const count = createState(1)
  const title = createState('初始')
  const $active = createState(false)
  const attached = vi.fn()
  host = document.body.appendChild(document.createElement('main'))
  dispose = render(
    () => (
      <Piv
        id={'item-' + val(count)}
        class={val($active) ? 'active' : 'idle'}
        style={{ opacity: val($active) ? 1 : 0.5 }}
        htmlProps={{ title: val(title), 'data-count': val(count) + 1 }}
        domRef={attached}
      >
        {val(title)}
      </Piv>
    ),
    host,
  )
  const element = host.firstElementChild as HTMLElement
  expect(element.id).toBe('item-1')
  expect(element.className).toBe('idle')
  expect(element.style.opacity).toBe('0.5')
  expect(element.title).toBe('初始')
  expect(element.getAttribute('data-count')).toBe('2')
  expect(element.textContent).toBe('初始')

  count.set(4)
  title.set('更新')
  $active.set(true)
  flush()
  expect(host.firstElementChild).toBe(element)
  expect(element.id).toBe('item-4')
  expect(element.className).toBe('active')
  expect(element.style.opacity).toBe('1')
  expect(element.title).toBe('更新')
  expect(element.getAttribute('data-count')).toBe('5')
  expect(element.textContent).toBe('更新')
  expect(attached).toHaveBeenCalledTimes(1)
})

test('属性直接接收 State 时自动取值并持续追踪，无需显式 val', () => {
  const id = createState('first')
  const title = createState('初始')
  const $active = createState(false)
  const $opacity = createState(0.5)
  const count = createState(1)
  host = document.body.appendChild(document.createElement('main'))
  dispose = render(
    () => (
      <Piv
        id={id}
        class={{ active: $active }}
        style={{ opacity: $opacity }}
        htmlProps={{ title, 'data-count': count }}
      >
        {title}
      </Piv>
    ),
    host,
  )
  const element = host.firstElementChild as HTMLElement
  expect(element.id).toBe('first')
  expect(element.classList.contains('active')).toBe(false)
  expect(element.style.opacity).toBe('0.5')
  expect(element.title).toBe('初始')
  expect(element.getAttribute('data-count')).toBe('1')
  expect(element.textContent).toBe('初始')

  id.set('second')
  title.set('更新')
  $active.set(true)
  $opacity.set(1)
  count.set(4)
  flush()
  expect(host.firstElementChild).toBe(element)
  expect(element.id).toBe('second')
  expect(element.classList.contains('active')).toBe(true)
  expect(element.style.opacity).toBe('1')
  expect(element.title).toBe('更新')
  expect(element.getAttribute('data-count')).toBe('4')
  expect(element.textContent).toBe('更新')
})
