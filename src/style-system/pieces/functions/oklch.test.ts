/** 验证普通与相对 OKLCH 通道、依赖消费和缺失内容边界。 */
import { token } from '../../token'
import { assert, expect, test } from 'vitest'
import { hasJSSContentOutput, type JSSValue } from '../../content'
import { oklch, oklchChannels } from './oklch'
import { condition } from '../../condition'
import { compileRules } from '../../css-root'
import { add } from './calc'

test.each([undefined, 1, 0, 0.8])('普通颜色正确输出透明度 %s', alpha => {
  const css = compileRules([
    [
      [condition('.Swatch')],
      'color',
      oklch({ lightness: 0.6, chroma: 0.12, hue: 250, alpha }),
    ],
  ])
  const opacity = alpha === undefined || alpha === 1 ? '' : ` / ${alpha}`
  expect(css).toContain(`color: oklch(0.6 0.12 250${opacity});`)
  expect(css).not.toContain('oklch(from ')
})

test('通道 Token 在编译时解析并保留其 CSS 引用', () => {
  const lightness = token(0.6, 'swatch-lightness')
  const css = compileRules([
    [
      [condition('.Swatch')],
      'color',
      oklch({ lightness, chroma: 0.12, hue: 250 }),
    ],
  ])
  expect(css).toContain('color: oklch(var(--swatch-lightness) 0.12 250);')
})

test('替换颜色变量的表达式后解析新通道依赖', () => {
  const original = token(oklch({ lightness: 0.6, chroma: 0.12, hue: 250 }), 'replacement-color')
  const lightness = token(0.4, 'replacement-lightness')
  original.default = oklch({ lightness, chroma: 0.08, hue: 30, alpha: 0 })
  const css = compileRules([[[condition('.Replaced')], 'color', original]])
  expect(css).toContain(
    '--replacement-color: oklch(var(--replacement-lightness) 0.08 30 / 0);',
  )
  expect(css).toContain('color: var(--replacement-color);')
})

test.each([
  [{}, 'l c h / alpha'],
  [{ lightness: 0.4 }, '0.4 c h / alpha'],
  [{ chroma: 0.08 }, 'l 0.08 h / alpha'],
  [{ hue: 30 }, 'l c 30 / alpha'],
  [{ alpha: 0 }, 'l c h / 0'],
])('相对颜色仅替换指定通道 %j', (changes, channels) => {
  const css = compileRules([
    [[condition('.Relative')], 'color', oklch('red', changes)],
  ])
  expect(css).toContain(`color: oklch(from red ${channels});`)
})

test('通道回调在编译消费时取得当前表达式，并保留内容对象的依赖身份', () => {
  let delta = -0.02
  const chroma = Object.assign(
    () => {
      throw new Error('内容对象不应作为回调执行')
    },
    { toCSSString: () => '0.08' },
  )
  const expression = oklch('red', {
    lightness: current => add(current, delta),
    chroma,
  })
  delta = -0.04
  const css = compileRules([[[condition('.Relative')], 'color', expression]])
  expect(css).toContain(
    'color: oklch(from red calc(l + -0.04) 0.08 h / alpha);',
  )
})

test('完整通道内容保留输出，来源或通道缺失时不产生颜色', () => {
  const relative = oklch('red', 'l c h / 0.4')
  assert(hasJSSContentOutput(relative), '相对颜色应提供直接输出')
  expect(relative.toCSSString()).toBe(
    'oklch(from red l c h / 0.4)',
  )
  const css = compileRules([
    [
      [condition('.Relative')],
      'color',
      oklch('red', 'calc(l + 0.1) c h / alpha'),
    ],
    [[condition('.MissingChannels')], 'color', oklch('red', undefined)],
    [[condition('.MissingSource')], 'color', oklch(undefined, {})],
    [
      [condition('.MissingChannel')],
      'color',
      oklch('red', { lightness: () => undefined }),
    ],
  ])
  expect(css).toContain('color: oklch(from red calc(l + 0.1) c h / alpha);')
  expect(css).not.toContain('.Missing')
})

test('直接构造通道时不提前读取闭包，实际消费使用当时的变化', () => {
  let delta = 0.1
  const changes = {
    lightness: (current: JSSValue) => add(current, delta),
  }
  const channels = oklchChannels(changes)
  delta = 0.2
  changes.lightness = current => add(current, delta * 2)
  const css = compileRules([[['.LazyChannels'], '--channels', channels]])
  expect(css).toContain('--channels: calc(l + 0.4) c h / alpha;')
})
