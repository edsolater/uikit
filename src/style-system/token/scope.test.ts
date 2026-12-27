/**
 * 实例 Token 写入作用域验证。
 *
 * 覆盖嵌套实例、异常退出和清除值，确认共享定义不承担实例状态。
 *
 * 不创建 DOM 或修改全局样式账本。
 */
import { expect, test } from 'vitest'
import { createState } from '@/foundation'
import { token } from './core'
import { surfaceStrength } from '../pieces/tokens/color/ui-action-colors'
import { cssTokenName } from './css'
import { collectTokenStyles, declareTokenStyles } from './scope'

test('对象声明使用完整名称，保留零值和撤销，分支不能作为赋值目标', () => {
  const size = token('auto', { name: 'sample-size', cases: ['bare'] })
  expect(declareTokenStyles({ 'sample-size': 0 })).toEqual(declareTokenStyles({ [size]: 0 }))
  expect(declareTokenStyles({ [size]: 0 })).toEqual({ [cssTokenName(size)]: 0 })
  expect(declareTokenStyles({ 'sample-size': undefined })).toEqual({ [cssTokenName(size)]: undefined })
  expect(() => declareTokenStyles({ bare: 0 })).toThrow('完整的 Token 名称')
})

test('共享表面强度可直接按语义名称覆盖同一控制点', () => {
  expect(declareTokenStyles({ 'surface-strength': 0.3 })).toEqual({
    [cssTokenName(surfaceStrength)]: 0.3,
  })
})

test('实例样式按字段保留动态来源，交给节点各自读取', () => {
  const size = token('auto')
  const current = createState<string | undefined>('16px')
  const styles = declareTokenStyles({ [size]: current })
  expect(styles[cssTokenName(size)]).toBe(current)
})

test('嵌套写入仅进入各自实例，离开作用域后不提供全局修改', () => {
  const gap = token('1rem', { name: 'scope-gap' })
  const outer = collectTokenStyles(() => {
    gap.set('2rem')
    const inner = collectTokenStyles(() => {
      gap.set('3rem')
    })
    expect(inner).toEqual({ [cssTokenName(gap)]: '3rem' })
    gap.set('4rem')
  })
  expect(outer).toEqual({ [cssTokenName(gap)]: '4rem' })
  expect(gap.default).toBe('1rem')
  expect(() => gap.set('5rem')).toThrow()
  expect(gap.default).toBe('1rem')
})

test('解释异常恢复上层实例，undefined只清除该实例本次覆盖', () => {
  const gap = token('1rem', { name: 'scope-clear-gap' })
  const failure = new Error('解释失败')
  const outer = collectTokenStyles(() => {
    gap.set('2rem')
    expect(() =>
      collectTokenStyles(() => {
        gap.set('3rem')
        throw failure
      }),
    ).toThrow(failure)
    gap.set(undefined)
  })
  expect(outer).toEqual({ [cssTokenName(gap)]: undefined })
  expect(collectTokenStyles(() => {})).toEqual({})
  expect(gap.default).toBe('1rem')
})

test('裸标量收集不接收需要编译的材料', () => {
  const target = token('red', { name: 'scope-target' })
  expect(() => collectTokenStyles(() => target.set(token('blue')))).toThrow('实例样式材料需要材料作用域')
})
