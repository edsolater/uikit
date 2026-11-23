/**
 * 本文件验证 Source 输入协议的类型关系。
 * 它不测试 val 的最终读取行为和 state 的转换实现。
 */
import type { MayArray } from '@edsolater/fnkit'
import { expectTypeOf, test } from 'vitest'
import type { State } from './index'
import type { MayArraySource, Source } from './source'

test('Source 接受普通值', () => {
  expectTypeOf<number[]>().toExtend<Source<number[]>>()
  expectTypeOf<{ id: string }[]>().toExtend<Source<{ id: string }[]>>()
  expectTypeOf<{ id: string }>().toExtend<Source<{ id: string }>>()
})

test('PromiseLike 直接成为完成值的 Source', () => {
  expectTypeOf<Promise<number>>().toExtend<Source<number>>()
  expectTypeOf<Promise<number>>().toExtend<Source<number | undefined>>()
})

test('完成值较窄的来源可传给接受较宽类型的读取方', () => {
  expectTypeOf<Source<string>>().toExtend<Source<string | number>>()
  expectTypeOf<State<string>>().toExtend<Source<string | number>>()
  expectTypeOf<PromiseLike<State<string>>>().toExtend<Source<string | number>>()
  expectTypeOf<Source<string | number>>().not.toExtend<Source<string>>()
})

test('MayArraySource 自身包含外层 Source', () => {
  expectTypeOf<MayArraySource<number>>().toEqualTypeOf<
    Source<MayArray<Source<number> | undefined>>
  >()
})
