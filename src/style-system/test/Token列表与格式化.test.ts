/** 验证 Token 的数组输出规则与可变内容。 */
import { token, type TokenData } from '../token'
import { expect, test, vi } from 'vitest'
import { condition } from '../condition'
import { compileRules } from '../css-root'
import { omit, type Rules } from '../rule'
import { joinTokens } from '../pieces/token-factory/list'
import { transitionValue, type Transition } from '../pieces/token-factory/transition'
import { arraySequenceToCSSString } from '../content'
import { cssTokenName } from '../token/css'

test.each([
  { options: undefined, output: '1px, 3px' },
  { options: 'in-list' as const, output: '1px, 3px' },
  { options: 'in-sequence' as const, output: '1px 3px' },
  { options: { separator: ',' }, output: '1px, 3px' },
  { options: { separator: ' ' }, output: '1px 3px' },
  { options: { separator: ' / ' }, output: '1px / 3px' },
])('joinTokens 在编译时应用拼接选项 $options', ({ options, output }) => {
  const produce = vi.fn(() => '3px')
  const joined = joinTokens(['1px', undefined, produce], options)
  expect(produce).not.toHaveBeenCalled()
  expect(compileRules([[['.Joined'], '--joined', joined]])).toContain(`--joined: ${output};`)
  expect(produce).toHaveBeenCalledOnce()
})

test('Key 能展开 joinTokens 生成的嵌套空格序列并只跳过 omit 项', () => {
  const inner = joinTokens([omit, '8px'], 'in-sequence')
  const padding = joinTokens([inner, '24px'], { separator: ' ' })
  const css = compileRules([[['.Joined'], 'padding', padding]])
  expect(css).toBe('.Joined {\npadding-right: 8px;\npadding-bottom: 24px;\npadding-left: 8px;\n}')
})

test('列表和过渡读取编译时的原始项，并只发布当前引用的变量', () => {
  const previous = token('1s', 'duration-before')
  const next = token('2s', 'duration-after')
  const items = [previous]
  const transition: Transition = ['opacity', previous, 'linear']
  const list = joinTokens(items)
  const motion = transitionValue(transition)

  items[0] = next
  transition[1] = next
  const css = compileRules([
    [['.Example'], '--duration-list', list],
    [['.Example'], 'transition', motion],
  ])
  expect(css).toContain('--duration-after: 2s;')
  expect(css).toContain('--duration-list: var(--duration-after);')
  expect(css).toContain('transition: opacity var(--duration-after) linear;')
  expect(css).not.toContain('--duration-before')
})

test('普通数组表达式使用逗号或空格，空项不占分隔位置', () => {
  const css = compileRules([
    [
      [condition('.ArrayValue')],
      'box-shadow',
      joinTokens(['1px 2px red', undefined, '3px 4px blue']),
    ],
    [
      [condition('.ArrayValue')],
      'padding',
      joinTokens([1, undefined, 2], 'in-sequence'),
    ],
  ])
  expect(css).toContain('box-shadow: 1px 2px red, 3px 4px blue;')
  expect(css).toContain('padding: 1 2;')
})
test('数组 Token 的子内容逐项编译，修改 content 后按新内容遍历', () => {
  const output = token<TokenData[]>(
    [
      {
        onCompile: (context, controller) => {
          controller.setContent(context, '2px')
        },
      },
      '3px',
    ],
    { toCSSString: arraySequenceToCSSString },
  )
  expect(
    compileRules([[[condition('.ChangingValue')], 'padding', output]]),
  ).toContain(`${cssTokenName(output)}: 2px 3px;`)
  output.default = [
    {
      onCompile: (context, controller) => {
        controller.setContent(context, '4px')
      },
    },
    '5px',
  ]
  expect(
    compileRules([[[condition('.ChangingValue')], 'padding', output]]),
  ).toContain(`${cssTokenName(output)}: 4px 5px;`)
})

test('Token 的显式 dependencies 在当前声明位置编译', () => {
  const nested = {
    onCompile: (context, controller) => {
      controller.setContent(context, '8px')
    },
  }
  const output = token('unused', {
    dependencies: [nested],
    toCSSString: (_, resolve) => resolve(nested),
  })
  expect(
    compileRules([[[condition('.ExplicitDependencies')], 'width', output]]),
  ).toContain(`${cssTokenName(output)}: 8px;`)
})

test('普通函数组合新内容时显式复用格式与资源，独立消费不丢扫描机会', () => {
  const dependency = token('dependency', {
    onFirstScan: () => [[['.DurationDependency'], 'display', 'block']],
  })
  const original = token<number>(200, {
    toCSSString: milliseconds => `${milliseconds}ms`,
    dependencies: [dependency],
    onFirstScan: () => [[['.DurationActivation'], 'visibility', 'visible']],
  })
  const changed = token(400, {
    toCSSString: milliseconds => `${milliseconds}ms`,
    dependencies: [dependency],
    onFirstScan: original.onFirstScan,
  })
  for (const includeOriginal of [true, false]) {
    const source: Rules = [
      [['.ChangedDuration'], 'transition-duration', changed],
    ]
    if (includeOriginal)
      source.push([['.OriginalDuration'], 'transition-duration', original])
    const css = compileRules(source)
    expect(css).toContain(`${cssTokenName(changed)}: 400ms;`)
    expect(css.includes(`${cssTokenName(original)}: 200ms;`)).toBe(includeOriginal)
    expect(css).toContain('.DurationDependency')
    expect(css).toContain('display: block;')
    expect(css).toContain('.DurationActivation')
    expect(css).toContain('visibility: visible;')
  }
})

test('业务可给数值 Token 指定输出规则，数组规则保持输入形状', () => {
  const doubled = token(3, {
    toCSSString: (number: number) => String(number * 2),
  })
  expect(
    compileRules([[[condition('.NumericValue')], 'z-index', doubled]]),
  ).toContain(`${cssTokenName(doubled)}: 6;`)
  const list = token<string[]>(['1px'], {
    toCSSString: arraySequenceToCSSString,
  })
  if (false) {
    // @ts-expect-error 数组输出规则绑定数组形状，不能替换成标量。
    list.default = '2px'
  }
  list.default = ['2px', '3px']
  expect(
    compileRules([[[condition('.ArrayShape')], 'padding', list]]),
  ).toContain(`${cssTokenName(list)}: 2px 3px;`)
})

test('数组输出规则没有可输出项时省略声明', () => {
  const css = compileRules([
    [[condition('.EmptyArray')], 'box-shadow', joinTokens([undefined, undefined])],
  ])
  expect(css).not.toContain('box-shadow:')
})

test('嵌套数组、列表 Token、零与 false 按层解析，null 和 undefined 跳过', () => {
  const css = compileRules([
    [
      [condition('.NestedValue')],
      'box-shadow',
      joinTokens([
        joinTokens(['1px', '2px', 'red'], 'in-sequence'),
        joinTokens(['3px', '4px', 'blue'], 'in-sequence'),
      ]),
    ],
    [
      [condition('.NestedValue')],
      '--nested',
      joinTokens([0, false, undefined, null, ['a', 0]]),
    ],
  ])
  expect(css).toContain('box-shadow: 1px 2px red, 3px 4px blue;')
  expect(css).toContain('--nested: 0, false, a, 0;')
})

test('嵌套 onCompile 结果按原位置读取，自定义输出规则也可读取各类子项', () => {
  const css = compileRules([
    [
      [condition('.ReadValue')],
      '--compiled',
      joinTokens([
        'first',
        [
          {
            onCompile: (context, controller) => {
              controller.setContent(context, 'second')
            },
          },
        ],
      ]),
    ],
    [
      [condition('.ReadValue')],
      'width',
      token([false, [1, 2], { label: 'plain' }], {
        name: 'custom-format',
        toCSSString: (items, resolve) => items.map(resolve).join(' | '),
      }),
    ],
  ])
  expect(css).toContain('--compiled: first, second;')
  expect(css).toContain('--custom-format: false | 1, 2 | [object Object];')
})

test('空数组与 null 不输出，空字符串作为现存内容输出，循环数组可控报错', () => {
  const css = compileRules([
    [[condition('.EmptyKinds')], '--empty-array', joinTokens([])],
    [[condition('.EmptyKinds')], '--null', joinTokens([null])],
    [[condition('.EmptyKinds')], '--empty-string', joinTokens([''])],
  ])
  expect(css).not.toContain('--empty-array:')
  expect(css).not.toContain('--null:')
  expect(css).toContain('--empty-string: ;')
  const cyclic: unknown[] = []
  cyclic.push(cyclic)
  expect(() =>
    compileRules([[[condition('.CycleValue')], '--cycle', token(cyclic)]]),
  ).toThrow('循环')
})
