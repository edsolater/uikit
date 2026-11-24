import { expect, test } from 'vitest'
import { createState } from '@/foundation'
import { toJSX } from './toJSX'

test('内容消费时读取来源并按完成值处理特殊内容', () => {
  const content = createState<bigint | symbol | undefined>(12n)
  expect(toJSX(content)).toBe('12')
  content.set(Symbol('说明'))
  expect(toJSX(content)).toBe('Symbol(说明)')
  content.set(undefined)
  expect(toJSX(content)).toBe('')
  const children = ['正文', 3]
  expect(toJSX(children)).toBe(children)
})
