/** 在浏览器中逐项比较真实层叠、条件撤回以及组合前后的取值。 */
import { expect, test } from 'vitest'
import { atom, baseMargin, compileRules, conditionToken, multiply, stateCondition, token, type JSSValuable } from '../index'
import { cssTokenName } from '../token'

const a = conditionToken(stateCondition('&.a'), 'atomA')
const b = conditionToken(stateCondition('&.b'), 'atomB')
const c = conditionToken(stateCondition('&.c'), 'atomC')
const ab = conditionToken(stateCondition('&.a.b'), 'atomAB')
const ac = conditionToken(stateCondition('&.a.c'), 'atomAC')
const wide = conditionToken(stateCondition('&.wide'), 'atomWide')
const big = conditionToken(stateCondition('&.big'), 'atomBig')
const hovered = conditionToken(stateCondition('&.hover'), 'atomHover')
const readyState = conditionToken(stateCondition('&.ready'), 'atomReady')
const darkState = conditionToken(stateCondition('&[data-theme="dark"]'), 'atomDark')
const plainState = conditionToken(stateCondition('&[data-appearance="plain"]'), 'atomPlain')
const desktop = conditionToken(stateCondition('@media (min-width: 1px)'), 'atomDesktop')

test('缺键、undefined、零与省略在悬停和禁用交集下分别保留或让出声明', () => {
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('button'))
  const states = [
    { [hovered]: 0.8 },
    { [hovered]: 0.8, [plainState]: undefined },
    { [hovered]: 0.8, [plainState]: 0 },
    { [hovered]: 0.8, [plainState]: 'revert-rule' },
  ]
  try {
    // 让位发生在 opacity 上。自定义属性内部的 revert-rule 只会撤回变量本身。
    style.textContent = ':where(.Sample) { opacity: 0.4 }' + compileRules(
      states.flatMap((state, index) => [
        [[`.Atom${index}`], 'opacity', atom(1, state)],
        [[`.Token${index}`], 'opacity', index === 3 ? plainState('revert-rule', token(1, { state: states[0] })) : token(1, { state })],
        [[`.Disabled${index}`], 'opacity', atom(1, { ...state, disabled: 'revert-rule' })],
      ]),
    )
    const css = getComputedStyle(item)
    for (const [hover, plain, disabled, expected] of [
      [false, false, false, ['1', '1', '1', '1']],
      [true, false, false, ['0.8', '0.8', '0.8', '0.8']],
      [true, true, false, ['0.8', '0.8', '0', '0.4']],
      [true, true, true, ['0.8', '0.8', '0', '0.4']],
      [true, false, false, ['0.8', '0.8', '0.8', '0.8']],
    ] as const) {
      item.disabled = disabled
      item.dataset.appearance = plain ? 'plain' : 'solid'
      for (const type of ['Atom', 'Token', 'Disabled']) {
        const actual = states.map((_, index) => {
          item.className = `Sample ${type}${index}${hover ? ' hover' : ''}`
          return css.opacity
        })
        expect(actual, type).toEqual(disabled && type === 'Disabled' ? Array(4).fill('0.4') : expected)
      }
    }
  } finally {
    item.remove()
    style.remove()
  }
})

test('整体条件与省略状态覆盖明暗两种颜色，撤回后外部样式重新生效', () => {
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    const color = readyState(atom('black', { [darkState]: 'white', [plainState]: 'revert-rule' }), 'revert-rule')
    const opacity = desktop(darkState(0, 'revert-rule'), 'revert-rule')
    style.textContent = ':where(.AtomNotice) { color: red; opacity: 0.4 }' + compileRules([
      [['.AtomNotice'], 'color', color],
      [['.AtomNotice'], 'opacity', opacity],
    ])
    item.className = 'AtomNotice'
    const css = getComputedStyle(item)
    for (const flags of [0, 1, 3, 2, 6, 7, 5, 4, 0]) {
      const ready = Boolean(flags & 1)
      const dark = Boolean(flags & 2)
      const plain = Boolean(flags & 4)
      item.classList.toggle('ready', ready)
      item.dataset.theme = dark ? 'dark' : 'light'
      item.dataset.appearance = plain ? 'plain' : 'solid'
      const label = JSON.stringify({ ready, dark, plain })
      const activeColor = dark ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)'
      expect(css.color, label).toBe(ready && !plain ? activeColor : 'rgb(255, 0, 0)')
      expect(css.opacity, label).toBe(dark ? '0' : '0.4')
    }
  } finally {
    item.remove()
    style.remove()
  }
})

test('交换操作数或移入变量后仍等于两组原生 CSS 分别层叠再相乘的结果', () => {
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    const size = atom('11px', { [a]: '13px', [b]: '17px', [c]: undefined })
    const factor = atom(2, { [b]: 3, [a]: 5, [c]: 7 })
    const product = token(multiply(size, factor), { name: 'atom-product' })
    style.textContent = `
      .AtomProduct { --size: 11px; --factor: 2; }
      .AtomProduct.a { --size: 13px; }
      .AtomProduct.b { --size: 17px; --factor: 3; }
      .AtomProduct.a { --factor: 5; }
      .AtomProduct.c { --factor: 7; }
    ` + compileRules([
      [['.AtomProduct'], 'width', multiply(size, factor)],
      [['.AtomProduct'], 'height', multiply(factor, size)],
      [['.AtomProduct'], 'padding-left', product],
      [['.AtomProduct'], 'z-index', multiply(factor, factor)],
    ])
    const css = getComputedStyle(item)
    for (const classes of ['', 'a', 'b', 'c', 'a b', 'b c', 'a c', 'a b c', '']) {
      item.className = 'AtomProduct ' + classes
      const multiplier = Number(css.getPropertyValue('--factor'))
      const expected = parseFloat(css.getPropertyValue('--size')) * multiplier
      expect(Number(css.zIndex), classes).toBe(multiplier ** 2)
      expect([css.width, css.height, css.paddingLeft], classes).toEqual(Array(3).fill(expected + 'px'))
    }
  } finally {
    item.remove()
    style.remove()
  }
})

test('显式优先的组合条件与普通条件同时命中时，乘积保留各自的胜出值', () => {
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    const size = atom('11px', { [b]: '17px', [ac]: '19px' })
    const factor = atom(2, { [ac]: 5 })
    style.textContent = `
      .AtomRank { --size: 11px; --factor: 2; }
      .AtomRank.a.c { --size: 19px; --factor: 5; }
      .AtomRank.b { --size: 17px; }
    ` + compileRules([
      [['.AtomRank'], 'width', multiply(size, factor)],
      [['.AtomRank'], 'height', multiply(factor, size)],
    ])
    const css = getComputedStyle(item)
    for (const classes of ['', 'b', 'a c', 'a b c', 'b']) {
      item.className = 'AtomRank ' + classes
      const size = parseFloat(css.getPropertyValue('--size'))
      const factor = Number(css.getPropertyValue('--factor'))
      expect([css.width, css.height], classes).toEqual([size * factor + 'px', size * factor + 'px'])
    }
  } finally {
    item.remove()
    style.remove()
  }
})

test('延迟因子放在左右两侧或变量里，切换状态和重新编译后尺寸一致', () => {
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    const size = atom('2px', { [wide]: '3px' })
    let width = 0
    let height = 0
    let padding = 0
    const right = multiply(size, () => ++width)
    const left = multiply(() => ++height, size)
    const variable = token(multiply(size, () => ++padding), { name: 'lazy-product' })
    const css = getComputedStyle(item)
    for (const factor of [1, 2]) {
      style.textContent = compileRules([
        [['.LazyProduct'], 'width', right],
        [['.LazyProduct'], 'height', left],
        [['.LazyProduct'], 'padding-left', variable],
      ])
      for (const wide of [false, true, false]) {
        item.className = wide ? 'LazyProduct wide' : 'LazyProduct'
        const expected = (wide ? 3 : 2) * factor + 'px'
        expect([css.width, css.height, css.paddingLeft]).toEqual([expected, expected, expected])
      }
    }
  } finally {
    item.remove()
    style.remove()
  }
})

test('原值、换算和嵌套默认值共享同一个 Atom，交换操作数及撤回状态后仍各自取值', () => {
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    const factor = atom(0.5, { [big]: 2 })
    const marginValue = multiply(baseMargin, factor)
    const nested = atom(factor, { [wide]: 5 })
    item.style.setProperty(cssTokenName(baseMargin), '20px')
    style.textContent = compileRules([
      [['.Shared'], 'width', multiply(factor, marginValue)],
      [['.Shared'], 'height', multiply(marginValue, factor)],
      [['.Shared'], 'padding-left', multiply('1px', multiply(factor, nested))],
      [['.Shared'], 'padding-right', multiply('1px', multiply(nested, factor))],
    ])
    const css = getComputedStyle(item)
    for (const [classes, length, padding] of [
      ['', '5px', '0.25px'],
      ['big', '80px', '4px'],
      ['big wide', '80px', '10px'],
      ['wide', '5px', '2.5px'],
      ['', '5px', '0.25px'],
    ] as const) {
      item.className = 'Shared ' + classes
      expect([css.width, css.height], classes).toEqual([length, length])
      expect([css.paddingLeft, css.paddingRight], classes).toEqual([padding, padding])
    }
  } finally {
    item.remove()
    style.remove()
  }
})

test('三个 Atom 的六种乘法顺序在全部状态交集下与独立层叠结果一致', () => {
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    const x = atom(() => 2, { [c]: 4, [ab]: 7 })
    const y = atom(3, { [a]: 5, [c]: 6 })
    const z = atom(1, { [c]: 2, [b]: 3 })
    const orders = [[x, y, z], [x, z, y], [y, x, z], [y, z, x], [z, x, y], [z, y, x]]
    const css = getComputedStyle(item)
    for (const [index, order] of orders.entries()) {
      const product = order.reduce<JSSValuable>((value, factor) => multiply(value, factor), '1px')
      style.textContent = compileRules([
        [['.Triple'], 'width', product],
        [['.Triple'], 'height', token(product)],
      ])
      // x 的双类选择器优先，y 和 z 的同权重规则分别由 c 和 b 胜出。
      for (const [classes, first, second, third] of [
        ['', 2, 3, 1],
        ['a', 2, 5, 1],
        ['b', 2, 3, 3],
        ['c', 4, 6, 2],
        ['a b', 7, 5, 3],
        ['a c', 4, 6, 2],
        ['b c', 4, 6, 3],
        ['a b c', 7, 6, 3],
      ] as const) {
        item.className = 'Triple ' + classes
        const expected = first * second * third + 'px'
        expect([css.width, css.height], `排列 ${index}，状态 ${classes}`).toEqual([expected, expected])
      }
    }
  } finally {
    item.remove()
    style.remove()
  }
})
