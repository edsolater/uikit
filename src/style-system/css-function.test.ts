/** 完整函数体按原文编译，同一函数的多次调用共用定义。 */
import { expect, test } from 'vitest'
import { cssFunction } from './css-function'
import { compileRules } from './css-root'

test('完整函数定义保留嵌套规则和分号，同名调用只登记一次', () => {
  const body = `
    --scale: if(style(--dense: yes): 1; else: 2);
    @media (width > 600px) { --scale: 3; }
    result: calc(var(--size) * var(--scale));
  `
  const scale = cssFunction(`
    @function --scale-size(--size <length>) returns <length> {${body}}
  `)
  const css = compileRules([
    [['.sample'], 'width', scale('10px')],
    [['.sample'], 'height', scale('20px')],
  ])
  expect(css.match(/@function --scale-size/g)).toHaveLength(1)
  expect(css).toContain('--scale-size(--size <length>) returns <length>')
  expect(css).toContain(body)
  expect(css).toContain('width: --scale-size(10px);')
  expect(css).toContain('height: --scale-size(20px);')
})
