/** 浏览器确认匿名 Token 的变量需求、状态、注册与局部修改。 */
import { stateCondition } from '../state-condition'
import { afterEach, expect, test } from 'vitest'
import { compileRules } from '../css-root'
import { token } from '../token'
import { modify } from '../operations/modify'
import { add, multiply } from '../pieces/functions/calc'
import { condition } from '../condition'
import { modification } from '../modification'
import { declare } from '../operations/declare'

afterEach(() => {
  document.body.replaceChildren()
  delete document.documentElement.dataset.large
  delete document.documentElement.dataset.latePhase
})

test.each(
  ['before', 'after'].flatMap(position =>
    ['9px', undefined].map(value => ({ position, value })),
  ),
)(
  '晚到根声明位置=$position、值=$value，默认保障不与显式基础竞争',
  ({ position, value }) => {
    const size = token('2px', {
      name: 'late-browser-size',
      address: ':where(:root)',
      state: [
        [stateCondition('&[data-late-phase]'), base => multiply(base, 2)],
      ],
    })
    const trigger = token(1, {
      compileWaveIndex: 2,
      onCompile(context, ast) {
        const nodes = ast.nodes()
        const anchor =
          position === 'before'
            ? { before: nodes[0] }
            : { after: nodes.at(-1)! }
        ast.insert(
          {
            ...anchor,
            conditionPath: {
              targetConditionPath: [condition(':where(:root)')],
              stateConditionPath: [],
            },
          },
          declare(size, value),
          { owner: context.node },
        )
      },
    })
    document.body.appendChild(document.createElement('style')).textContent =
      compileRules([
        [['.LateRoot'], 'width', size],
        [['.LateRoot'], 'min-width', 'var(--late-browser-size, 5px)'],
        [['.LateTrigger'], 'order', trigger],
      ])
    const target = document.body.appendChild(document.createElement('div'))
    target.className = 'LateRoot'
    if (value === undefined)
      expect(getComputedStyle(target).minWidth).toBe('5px')
    else expect(getComputedStyle(target).width).toBe('9px')
    document.documentElement.dataset.latePhase = ''
    if (value === undefined)
      expect(getComputedStyle(target).minWidth).toBe('5px')
    else expect(getComputedStyle(target).width).toBe('18px')
  },
)

test.each([false, true])(
  '多个晚到显式声明仍按实际书写顺序取最后值，反序=%s',
  reverse => {
    const size = token('2px', {
      name: 'late-explicit-order',
      address: ':where(:root)',
    })
    const trigger = token(1, {
      compileWaveIndex: 2,
      onCompile(context, ast) {
        const anchor = ast.nodes()[0]
        for (const value of reverse ? ['9px', '7px'] : ['7px', '9px']) {
          ast.insert(
            {
              before: anchor,
              conditionPath: {
                targetConditionPath: [condition(':where(:root)')],
                stateConditionPath: [],
              },
            },
            declare(size, value),
            { owner: context.node },
          )
        }
      },
    })
    document.body.appendChild(document.createElement('style')).textContent =
      compileRules([
        [['.ExplicitOrder'], 'width', size],
        [['.ExplicitTrigger'], 'order', trigger],
      ])
    const target = document.body.appendChild(document.createElement('div'))
    target.className = 'ExplicitOrder'
    expect(getComputedStyle(target).width).toBe(reverse ? '7px' : '9px')
  },
)

test.each([
  'size-modify-1-base',
  'size-modify-1-step-1',
  'size-modify-1-step-1-identity',
  'size-modify-1-step-1-candidate-1',
  'size-modify-1-step-1-present',
])('合法公开名称 %s 不与修改产物串值，重复编译输出稳定', name => {
  const size = token('2px', {
    name: 'size',
    registration: { syntax: '<length>', inherits: false, initialValue: '2px' },
  })
  const sentinel = token('99px', name)
  const rules: import('../rule').Rules = [
    [['.Collision'], 'height', sentinel],
    [['.Collision'], 'width', size],
    [
      ['.Collision'],
      ...modify(size, {
        type: 'expression',
        detail: current => add(current, '1px'),
      }),
    ],
  ]
  const css = compileRules(rules)
  compileRules([
    [['.Unrelated'], 'width', token('1px', { state: { hover: '2px' } })],
  ])
  expect(compileRules(rules)).toBe(css)
  document.body.appendChild(document.createElement('style')).textContent = css
  const target = document.body.appendChild(document.createElement('div'))
  target.className = 'Collision'
  expect(getComputedStyle(target).width).toBe('3px')
  expect(getComputedStyle(target).height).toBe('99px')
})

test('直接表达式读取子元素覆盖，包装为变量后还可单独修改', () => {
  const source = token('8px', { name: 'local-gap', address: '.Parent' })
  const expression = multiply(source, 2)
  const definition = token(expression, 'local-double-gap')
  document.body.appendChild(document.createElement('style')).textContent =
    compileRules([
      [['.Parent'], 'padding-left', expression],
      [['.Local, .Neighbor'], 'padding-left', expression],
      [['.Local, .Neighbor'], 'padding-top', definition],
      [['.Local'], ...declare(source, '12px')],
    ])
  const parent = document.body.appendChild(document.createElement('div'))
  parent.className = 'Parent'
  const local = parent.appendChild(document.createElement('div'))
  local.className = 'Local'
  const neighbor = parent.appendChild(document.createElement('div'))
  neighbor.className = 'Neighbor'
  expect(getComputedStyle(parent).paddingLeft).toBe('16px')
  expect(getComputedStyle(local).paddingLeft).toBe('24px')
  expect(getComputedStyle(local).paddingTop).toBe('24px')
  expect(getComputedStyle(neighbor).paddingLeft).toBe('16px')
  local.style.setProperty('--local-double-gap', '6px')
  expect(getComputedStyle(local).paddingLeft).toBe('24px')
  expect(getComputedStyle(local).paddingTop).toBe('6px')
  expect(getComputedStyle(neighbor).paddingTop).toBe('16px')
  local.style.removeProperty('--local-double-gap')
  expect(getComputedStyle(local).paddingTop).toBe('24px')
})

test.each(['name', 'state', 'address', 'registration', 'modify'] as const)(
  'Token 带 %s 配置或修改时仍从同一个变量取值',
  kind => {
    const size = token(
      '4px',
      kind === 'name'
        ? { name: 'explicit-size' }
        : kind === 'state'
          ? { state: [[stateCondition('&[data-large]'), '8px']] }
          : kind === 'address'
            ? { address: '.Target' }
            : kind === 'registration'
              ? {
                  registration: {
                    syntax: '<length>',
                    inherits: true,
                    initialValue: '1px',
                  },
                }
              : {},
    )
    const rules: import('../rule').Rules = [[['.Target'], 'width', size]]
    if (kind === 'modify')
      rules.push([
        ['.Target'],
        ...modify(size, {
          type: 'expression',
          detail: current => add(current, '3px'),
        }),
      ])
    const style = document.body.appendChild(document.createElement('style'))
    style.textContent = compileRules(rules)
    const target = document.body.appendChild(document.createElement('div'))
    target.className = 'Target'
    expect(getComputedStyle(target).width).toBe(
      kind === 'modify' ? '7px' : '4px',
    )
    expect(style.textContent).toContain(`width: ${size.toCSSString()};`)
    if (kind === 'state') {
      target.dataset.large = ''
      expect(getComputedStyle(target).width).toBe('8px')
      delete target.dataset.large
      expect(getComputedStyle(target).width).toBe('4px')
    }
  },
)

test('晚到编译回调插入的条件修改得到 7px，条件外仍为 4px', () => {
  const size = token('4px')
  const trigger = token(1, {
    compileWaveIndex: 3,
    onCompile(context, ast) {
      ast.insert(
        {
          after: context.node,
          conditionPath: {
            targetConditionPath: [condition('.Late[data-change]')],
            stateConditionPath: [],
          },
        },
        modify(size, {
          type: 'expression',
          detail: current => add(current, '3px'),
        }),
        { owner: context.node },
      )
    },
  })
  document.body.appendChild(document.createElement('style')).textContent =
    compileRules([
      [['.Late'], 'width', size],
      [['.Trigger'], 'opacity', trigger],
    ])
  const changed = document.body.appendChild(document.createElement('div'))
  changed.className = 'Late'
  changed.dataset.change = ''
  const neighbor = document.body.appendChild(document.createElement('div'))
  neighbor.className = 'Late'
  expect(getComputedStyle(changed).width).toBe('7px')
  expect(getComputedStyle(neighbor).width).toBe('4px')
  delete changed.dataset.change
  expect(getComputedStyle(changed).width).toBe('4px')
})

test('匿名目标与匿名配方各自取得名称，两个来源不会因分配冲突而串值', () => {
  const first = token('oklch(0.4 0.1 120)'),
    second = token('oklch(0.6 0.1 240)')
  const recipe = modification({ type: 'color', detail: { alpha: 0.5 } })
  document.body.appendChild(document.createElement('style')).textContent =
    compileRules([
      [['.First'], 'color', first],
      [['.First'], ...modify(first, recipe)],
      [['.Second'], 'color', second],
      [['.Second'], ...modify(second, recipe)],
    ])
  const a = document.body.appendChild(document.createElement('div'))
  a.className = 'First'
  const b = document.body.appendChild(document.createElement('div'))
  b.className = 'Second'
  expect(getComputedStyle(a).color).toBe('oklch(0.4 0.1 120 / 0.5)')
  expect(getComputedStyle(b).color).toBe('oklch(0.6 0.1 240 / 0.5)')
})
