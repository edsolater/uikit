/** 验证逐次扫描、首次扫描与编译通知各自的次数。 */
import { expect, test, vi } from 'vitest'
import { compileRules, createJSSContent, type JSSScanContext, token } from '../index'
import type { ASTController } from '../compiler/contracts'
import { cssTokenName } from '../token/css'

test('只有扫描回调的内容也能在跨波和嵌套位置收到通知', () => {
  const scanOnly = vi.fn<(context: JSSScanContext, ast: ASTController) => void>()
  const first = vi.fn()
  const compile = vi.fn()
  const shared = token('3px', {
    onScan: scanOnly,
    onFirstScan: first,
    onCompile: compile,
    compileWaveIndex: 2,
  })
  const only = { onScan: vi.fn() }
  const nested = createJSSContent(resolve => resolve(shared), [shared, only])
  const css = compileRules([
    [['.Button'], 'margin', nested],
    [['.Button'], 'outline-offset', shared],
    [['.Card'], 'padding', shared],
  ])
  expect(css).toContain(`${cssTokenName(shared)}: 3px;`)
  expect(css).toContain(`margin: var(${cssTokenName(shared)});`)
  expect(first).toHaveBeenCalledTimes(1)
  expect(compile).toHaveBeenCalledTimes(1)
  const calls = scanOnly.mock.calls.map(([context]) => [
    context.conditionPath.targetConditionPath[0].header, context.key,
  ])
  for (const [selector, key] of [
    ['.Button', 'margin'], ['.Button', 'outline-offset'], ['.Card', 'padding'],
  ]) {
    expect(calls.filter(([path, property]) => path === selector && property === key).length).toBeGreaterThan(1)
  }
  expect(only.onScan.mock.calls.length).toBeGreaterThan(1)
  expect(compileRules([[[ '.Unused' ], 'margin', only]])).toBe('')
})

test('逐次扫描交付同一 AST 和每个声明消费时的实际路径', () => {
  const visits: string[][] = []
  const controllers = new Set<ASTController>()
  const source = token('3px', {
    onScan(context, ast) {
      controllers.add(ast)
      expect(ast.search({
        conditionPath: context.conditionPath,
        key: context.key,
      })).toContain(context.node)
      expect(ast.usesContent(context.node, context.input)).toBe(true)
      visits.push(context.conditionPath.targetConditionPath.map(condition => condition.header))
    },
  })
  const value = createJSSContent(resolve => resolve(source), [source])
  const css = compileRules([
    [['@layer scan-test', '.Card', '> .Button'], 'margin', value],
    [['.Card'], 'padding', source],
  ])
  expect(controllers.size).toBe(1)
  expect(visits).toEqual([
    ['@layer scan-test', '.Card', '> .Button'],
    ['.Card'],
  ])
  expect(css).toContain(`${cssTokenName(source)}: 3px;`)
  expect(css).toContain(`padding: var(${cssTokenName(source)});`)
})
