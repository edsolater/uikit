/** 用真实 DOM 与 ResizeObserver 验收尺寸 Token 的使用、移动和释放。 */
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createState, flush, render, state, val } from '@/foundation'
import { Piv } from '@/components/Piv/Piv'
import { ElementDeclarationsContext } from '@/components/Piv/elementDeclarations'
import { bindStyleConfig } from '@/components/tools/styleConfig'
import { createTokenStyleReader, cssTokenName, compileCSS, condition, createJSSContent, cssRoot, key, multiply, ph, pw, rule, sh, sw, token, toNearestSpace, type RulesHandle } from '../index'

let host: HTMLElement
let handles: RulesHandle[]
let dispose: (() => void) | undefined

beforeEach(() => {
  host = document.body.appendChild(document.createElement('main'))
  handles = []
})

afterEach(() => {
  dispose?.()
  dispose = undefined
  for (const handle of handles) handle.remove()
  cssRoot.mount({ createHost: true })
  host.remove()
  vi.restoreAllMocks()
})

/** 直接设定物理边框盒，便于区分内容尺寸与结果的小数。 */
function box(parent: HTMLElement, className: string, width: number, height: number) {
  const element = parent.appendChild(document.createElement('div'))
  element.className = className
  element.style.cssText = `box-sizing:border-box;width:${width}px;height:${height}px;padding:10px;border:5px solid`
  return element
}

const inline = (element: HTMLElement, ...variables: string[]) =>
  variables.map(variable => element.style.getPropertyValue(variable))

test('父元素单位决定宽高，自身单位决定外边距，父元素缩放后实际布局随之更新', async () => {
  const parent = box(host, 'unit-container', 600, 400)
  const child = parent.appendChild(document.createElement('div'))
  child.className = 'unit-child'
  handles.push(
    rule('.unit-child', 'width', multiply(50, pw)),
    rule('.unit-child', 'height', multiply(25, ph)),
    rule('.unit-child', 'margin-left', multiply(10, sw)),
    rule('.unit-child', 'margin-top', multiply(20, sh)),
  )
  cssRoot.mount({ createHost: true })

  function layout() {
    const outer = parent.getBoundingClientRect()
    const inner = child.getBoundingClientRect()
    // 扣除父元素的 5px 边框和 10px 内边距，得到子元素相对内容区的位移。
    return {
      width: inner.width,
      height: inner.height,
      left: inner.left - outer.left - 15,
      top: inner.top - outer.top - 15,
    }
  }

  await expect.poll(layout).toEqual({ width: 300, height: 100, left: 30, top: 20 })
  parent.style.width = '800px'
  parent.style.height = '600px'
  await expect.poll(layout).toEqual({ width: 400, height: 150, left: 40, top: 30 })
})

test('自身与父元素尺寸改变后，四个自定义单位按实际长度重新吸附到最近的间距档位', async () => {
  const parent = box(host, 'nearest-container', 700, 300)
  const child = parent.appendChild(document.createElement('div'))
  child.className = 'nearest-probe'
  child.style.cssText = 'box-sizing:border-box;width:400px;height:200px'
  handles.push(
    rule('.nearest-probe', 'padding-left', toNearestSpace(multiply(3, sw))),
    rule('.nearest-probe', 'padding-top', toNearestSpace(multiply(3, sh))),
    rule('.nearest-probe', 'padding-right', toNearestSpace(multiply(3, pw))),
    rule('.nearest-probe', 'padding-bottom', toNearestSpace(multiply(3, ph))),
  )
  cssRoot.mount({ createHost: true })

  const css = getComputedStyle(child)
  const padding = () => [css.paddingLeft, css.paddingTop, css.paddingRight, css.paddingBottom]
  await expect.poll(padding).toEqual(['12px', '6px', '20px', '8px'])

  child.style.width = '500px'
  child.style.height = '250px'
  await expect.poll(padding).toEqual(['16px', '8px', '20px', '8px'])

  parent.style.width = '900px'
  parent.style.height = '350px'
  await expect.poll(padding).toEqual(['16px', '8px', '24px', '12px'])
})

test('静态挂载只测实际主体的边框盒，尺寸变动直接更新 CSS', async () => {
  const parent = box(host, 'size-card', 800, 300)
  parent.style.setProperty('--sw', '99px')
  parent.style.setProperty('--sh', '88px')
  const button = box(parent, 'size-button', 400, 200)
  const late = box(host, 'size-button', 300, 125.5)
  const observe = vi.spyOn(ResizeObserver.prototype, 'observe')
  const search = vi.spyOn(Document.prototype, 'querySelectorAll')
  const scanned = vi.fn()
  const measured = token(multiply(3, sw), { onScan: scanned })
  const margin = rule(['@layer size-check', '.size-card', '> .size-button'], 'margin-left', measured)
  handles.push(
    margin,
    rule(['.size-card', '> .size-button', '&:is(:hover, :focus)', '&.size-button'], 'outline-offset', sh),
  )

  expect(compileCSS()).toContain('calc(3 * var(--sw))')
  expect(observe).not.toHaveBeenCalled()
  cssRoot.mount({ createHost: true })
  expect(getComputedStyle(button).getPropertyValue('--sw')).toBe('')
  expect(getComputedStyle(button).getPropertyValue('--sh')).toBe('')
  await expect.poll(() => inline(button, '--sw', '--sh')).toEqual(['4px', '2px'])
  expect(getComputedStyle(button).marginLeft).toBe('12px')
  expect(observe.mock.calls).toEqual([[button, { box: 'border-box' }]])
  const calls = scanned.mock.calls.length
  const searches = search.mock.calls.length
  button.style.width = '500px'
  await expect.poll(() => getComputedStyle(button).marginLeft).toBe('15px')
  expect(scanned.mock.calls.length).toBe(calls)
  expect(search.mock.calls.length).toBe(searches)
  margin.remove()
  cssRoot.mount()
  expect(inline(button, '--sw', '--sh')).toEqual(['5px', '2px'])

  late.remove()
  late.style.writingMode = 'vertical-rl'
  parent.append(late)
  await expect.poll(() => inline(late, '--sw', '--sh')).toEqual(['3px', '1.255px'])
  parent.className = 'size-off'
  await expect.poll(() => inline(button, '--sw', '--sh')).toEqual(['', ''])
  expect(inline(late, '--sw', '--sh')).toEqual(['', ''])
  parent.className = 'size-card'
  await expect.poll(() => inline(button, '--sw', '--sh')).toEqual(['5px', '2px'])
  expect(button.style.borderWidth).toBe('5px')
})

test('选择器列表与关系在 DOM 变化后重新匹配，内联字段自身写入不引发再次搜索', async () => {
  const first = box(host, 'size-list', 350, 200)
  const second = box(host, 'size-alternate', 280, 200)
  const flag = box(first, 'size-flag', 50, 50)
  const button = box(first, 'size-match', 150, 50)
  const other = box(second, 'size-match', 175, 50)
  const search = vi.spyOn(Document.prototype, 'querySelectorAll')
  handles.push(rule(
    [condition('.size-list, .size-alternate'), condition('&:has(> .size-flag) > .size-match[style]')],
    'outline-offset',
    sw,
  ))
  cssRoot.mount({ createHost: true })
  const initialSearches = search.mock.calls.length
  await expect.poll(() => inline(button, '--sw', '--sh')).toEqual(['1.5px', '0.5px'])
  expect(search.mock.calls.length).toBe(initialSearches)
  expect(inline(other, '--sw')).toEqual([''])

  second.prepend(flag)
  await expect.poll(() => inline(other, '--sw', '--sh')).toEqual(['1.75px', '0.5px'])
  expect(inline(button, '--sw', '--sh')).toEqual(['', ''])
  flag.className = 'size-off'
  await expect.poll(() => inline(other, '--sw')).toEqual([''])
})

test('多个元素共用父级测量，换父立即解除旧值，最后一个来源退出才停止观察', async () => {
  const first = box(host, 'size-parent', 800, 300)
  const second = box(host, 'size-parent', 640, 220)
  second.style.writingMode = 'vertical-rl'
  const child = box(first, 'size-child', 200, 75)
  const observe = vi.spyOn(ResizeObserver.prototype, 'observe')
  const unobserve = vi.spyOn(ResizeObserver.prototype, 'unobserve')
  const own = rule('.size-parent', 'outline-offset', sw)
  const children = rule('.size-child', 'margin-left', pw)
  const height = rule('.size-child', 'margin-top', ph)
  handles.push(own, children, height)
  cssRoot.mount({ createHost: true })
  await expect.poll(() => inline(child, '--pw', '--ph')).toEqual(['8px', '3px'])
  expect(inline(first, '--sw', '--sh')).toEqual(['8px', '3px'])
  expect(observe.mock.calls.map(([target]) => target)).toEqual([first, second])
  const another = box(first, 'size-child', 90, 65)
  await expect.poll(() => inline(another, '--pw', '--ph')).toEqual(['8px', '3px'])
  expect(observe).toHaveBeenCalledTimes(2)
  cssRoot.mount()
  expect(observe).toHaveBeenCalledTimes(2)

  second.append(child)
  await Promise.resolve()
  expect(inline(child, '--pw', '--ph')).toEqual(['6.4px', '2.2px'])
  first.style.width = '900px'
  await expect.poll(() => inline(another, '--pw')).toEqual(['9px'])
  expect(inline(child, '--pw', '--ph')).toEqual(['6.4px', '2.2px'])

  own.remove()
  cssRoot.mount()
  expect(inline(first, '--sw', '--sh')).toEqual(['', ''])
  expect(unobserve).not.toHaveBeenCalled()
  height.remove()
  cssRoot.mount()
  expect(inline(child, '--pw', '--ph')).toEqual(['6.4px', '2.2px'])
  children.remove()
  cssRoot.mount()
  expect(inline(child, '--pw', '--ph')).toEqual(['', ''])
  expect(new Set(unobserve.mock.calls.map(([target]) => target))).toEqual(new Set([first, second]))
})

test('相同 CSS 文本仍撤销需求，编译失败保留此前尺寸，实测零写入像素', async () => {
  const element = host.appendChild(document.createElement('div'))
  element.className = 'size-zero'
  element.style.cssText = 'width:0;height:0;color:red'
  const dormant = createJSSContent(() => '1', [sw])
  const size = rule('.size-zero', 'margin-left', sw)
  handles.push(rule('.size-zero', 'opacity', dormant), size)
  cssRoot.mount({ createHost: true })
  await expect.poll(() => inline(element, '--sw', '--sh')).toEqual(['0px', '0px'])
  const style = document.querySelector('style#css-root')!
  const css = style.textContent
  const invalid = rule(condition('.size-zero::before'), 'width', pw)
  handles.push(invalid)
  expect(() => cssRoot.mount()).toThrow('尺寸 Token 无法测量伪元素')
  expect(style.textContent).toBe(css)
  expect(inline(element, '--sw', '--sh')).toEqual(['0px', '0px'])
  invalid.remove()
  size.replace('var(--sw)')
  cssRoot.mount()
  expect(style.textContent).toBe(css)
  expect(inline(element, '--sw', '--sh')).toEqual(['', ''])
  expect(element.style.color).toBe('red')
})

test('同址组合只观察实际采纳的来源', async () => {
  const parent = box(host, 'size-container', 320, 180)
  const element = box(parent, 'size-joined', 90, 65)
  const offset = key('outline-offset', { join: values => values.at(-1)! })
  const first = rule('.size-joined', offset, sw)
  const last = rule('.size-joined', offset, '7px')
  handles.push(first, last)
  const observe = vi.spyOn(ResizeObserver.prototype, 'observe')
  cssRoot.mount({ createHost: true })
  expect(observe).not.toHaveBeenCalled()
  expect(getComputedStyle(element).outlineOffset).toBe('7px')

  last.replace('var(--sw)')
  cssRoot.mount()
  expect(observe).not.toHaveBeenCalled()

  last.replace(pw)
  cssRoot.mount()
  await expect.poll(() => inline(element, '--pw', '--ph')).toEqual(['3.2px', '1.8px'])
  expect(observe.mock.calls.map(([target]) => target)).toEqual([parent])
  expect(inline(element, '--sw', '--sh')).toEqual(['', ''])

  last.remove()
  cssRoot.mount()
  await expect.poll(() => inline(element, '--sw', '--sh')).toEqual(['0.9px', '0.65px'])
  expect(inline(element, '--pw', '--ph')).toEqual(['', ''])
})

test('原生元素按当前内联材料共享父级，过期字段和同名手写值不启动观察', async () => {
  const parent = box(host, 'size-native', 640, 200)
  const child = box(parent, 'size-native-child', 100, 60)
  const other = box(parent, 'size-native-child', 100, 60)
  const observe = vi.spyOn(ResizeObserver.prototype, 'observe')
  let clearFirst!: () => void
  let clearSecond!: () => void
  const gap = token('0px', { name: 'native-gap', address: '.size-native-child' })
  const field = cssTokenName(gap)
  const material = multiply(2, pw)
  const apply = () => gap.set(material)
  const first = createTokenStyleReader(apply, clear => { clearFirst = clear })
  const second = createTokenStyleReader(apply, clear => { clearSecond = clear })
  try {
    const value = String(first()[field])
    const next = String(second()[field])
    child.style.setProperty(field, value)
    other.style.setProperty(field, next)
    await expect.poll(() => inline(child, '--pw', '--ph')).toEqual(['6.4px', '2px'])
    expect(inline(other, '--pw', '--ph')).toEqual(['6.4px', '2px'])
    expect(observe).toHaveBeenCalledExactlyOnceWith(parent, { box: 'border-box' })
    clearFirst()
    expect(inline(child, '--pw', '--ph')).toEqual(['', ''])
    expect(inline(other, '--pw', '--ph')).toEqual(['6.4px', '2px'])
    other.style.setProperty(field, 'calc(2 * var(--pw))')
    await Promise.resolve()
    expect(inline(other, '--pw', '--ph')).toEqual(['', ''])
  } finally {
    clearFirst()
    clearSecond()
  }
})

test('实例材料只在真实内联字段生效时观察，直接 DOM 覆盖与组件覆盖都能撤销', async () => {
  const active = createState<ReturnType<typeof token> | string | undefined>(undefined)
  const override = createState<string | undefined>(undefined)
  const target = token('2px', { name: 'instance-gap', address: '.instance-size' })
  const material = token(multiply(3, sw), { name: 'instance-shaped-gap' })
  const instanceStyle = { $gap: (value: Parameters<typeof target.set>[0]) => target.set(value) }
  const staticSize = rule('.instance-shared', 'outline-offset', sh)
  handles.push(rule('.instance-size', 'margin-left', target), staticSize)
  cssRoot.mount({ createHost: true })
  const observe = vi.spyOn(ResizeObserver.prototype, 'observe')
  const unobserve = vi.spyOn(ResizeObserver.prototype, 'unobserve')
  const carrier = document.createElement('div')
  dispose = render(() => {
    const binding = bindStyleConfig(instanceStyle, { $styleConfig: state(() => ({ $gap: val(active) })) })
    return <>
      <ElementDeclarationsContext value={[binding]}>
        <Piv class="instance-size" style={state(() => ({
          width: '400px',
          height: '200px',
          color: 'red',
          [cssTokenName(target)]: val(override),
        }))} />
      </ElementDeclarationsContext>
      <Piv class="instance-size" />
    </>
  }, carrier)
  const [first, second] = Array.from(carrier.children) as HTMLElement[]
  expect(observe).not.toHaveBeenCalled()
  active.set(material)
  flush()
  expect(observe).not.toHaveBeenCalled()
  host.append(carrier)
  await expect.poll(() => getComputedStyle(first).marginLeft).toBe('12px')
  expect(inline(first, '--sw', '--sh')).toEqual(['4px', '2px'])
  expect(inline(second, '--sw', '--sh')).toEqual(['', ''])
  expect(observe.mock.calls).toEqual([[first, { box: 'border-box' }]])

  // 直接操作 DOM，不经过组件样式合并。手写相同变量引用不携带材料来源。
  const original = first.style.getPropertyValue('--instance-gap')
  second.style.setProperty('--unrelated', original)
  first.style.setProperty('--instance-gap', 'var(--instance-shaped-gap)')
  await Promise.resolve()
  expect(inline(first, '--sw', '--sh')).toEqual(['', ''])
  expect(unobserve).toHaveBeenCalledExactlyOnceWith(first)
  expect(observe).toHaveBeenCalledTimes(1)
  first.style.setProperty('--instance-gap', original)
  await expect.poll(() => getComputedStyle(first).marginLeft).toBe('12px')
  unobserve.mockClear()

  override.set('10px')
  flush()
  expect(getComputedStyle(first).marginLeft).toBe('10px')
  // 原生样式变动在 MutationObserver 通知时生效。
  await Promise.resolve()
  expect(inline(first, '--sw', '--sh')).toEqual(['', ''])
  expect(unobserve).toHaveBeenCalledExactlyOnceWith(first)
  override.set(undefined)
  flush()
  await expect.poll(() => getComputedStyle(first).marginLeft).toBe('12px')
  observe.mockClear()
  unobserve.mockClear()

  first.classList.add('instance-shared')
  await Promise.resolve()
  active.set('7px')
  flush()
  expect(getComputedStyle(first).marginLeft).toBe('7px')
  expect(inline(first, '--sw', '--sh')).toEqual(['4px', '2px'])
  expect(unobserve).not.toHaveBeenCalled()
  staticSize.remove()
  cssRoot.mount()
  expect(unobserve).toHaveBeenCalledExactlyOnceWith(first)
  expect(inline(first, '--sw', '--sh')).toEqual(['', ''])
  expect(first.style.color).toBe('red')
  const fixed = token(sw, {
    toCSSString(_value, resolve) {
      resolve(sw)
      return '9px'
    },
  })
  active.set(fixed)
  flush()
  expect(getComputedStyle(first).marginLeft).toBe('9px')
  expect(observe).not.toHaveBeenCalled()
  active.set(material)
  flush()
  await expect.poll(() => getComputedStyle(first).marginLeft).toBe('12px')
  dispose()
  dispose = undefined
  expect(inline(first, '--sw', '--sh')).toEqual(['', ''])
  expect(unobserve).toHaveBeenCalledTimes(2)
})

test('不同地址的具名材料只为实际消费尺寸的实例字段建立观察', async () => {
  const left = token('2px', { name: 'size-field-left', address: '.size-left' })
  const right = token('2px', { name: 'size-field-right', address: '.size-right' })
  const fixed = token('3px', { name: 'size-fixed', address: '.size-left' })
  const sized = token(multiply(3, sw), { name: 'size-measured', address: '.size-right' })
  handles.push(
    rule('.size-left', 'margin-left', left),
    rule('.size-right', 'margin-left', right),
  )
  cssRoot.mount({ createHost: true })
  const observe = vi.spyOn(ResizeObserver.prototype, 'observe')
  dispose = render(() => {
    const binding = bindStyleConfig(
      { $left: () => left.set(fixed), $right: () => right.set(sized) },
      { $styleConfig: { $left: true, $right: true } },
    )
    return <ElementDeclarationsContext value={[binding]}>
      <Piv class="size-left" style={{ '--size-field-right': '10px' }} />
    </ElementDeclarationsContext>
  }, host)
  expect(getComputedStyle(host.firstElementChild!).marginLeft).toBe('3px')
  expect(observe).not.toHaveBeenCalled()
})
