/** 完整名称与分支共用一张表，临时定义只保留弱引用。 */
import { assert, isArray } from '@edsolater/fnkit'
import type { JSSValuable, JSSValue } from '../content'
import { isChoiceMap, type TokenChoice } from './value-state'
import type { Token, TokenOptions } from './core'

const byName = new Map<string, { ref: WeakRef<Token>; match?: string | number }>()
const release = new FinalizationRegistry<{ names: string[]; ref: WeakRef<Token> }>(({ names, ref }) => {
  // 旧对象的清理可能晚于同名新对象的登记。
  for (const name of names) {
    if (byName.get(name)?.ref === ref) byName.delete(name)
  }
})

/** 先检查整组键，再一次发布，避免失败定义留下部分绑定。 */
export function registerToken(token: Token, cases: TokenOptions['cases'] = {}): void {
  const entries = new Map<string, string | number | undefined>([[token.name, undefined]])
  const branches = isArray(cases) ? cases.map(key => [key, key] as const) : Object.entries(cases)
  for (const [key, match] of branches) {
    assert(!entries.has(key), `Token 名称重复：${key}`)
    entries.set(key, match)
  }
  for (const key of entries.keys()) {
    assert(!byName.get(key)?.ref.deref(), `Token 名称重复：${key}`)
  }
  const ref = new WeakRef(token)
  for (const [key, match] of entries) byName.set(key, { ref, match })
  release.register(token, { names: [...entries.keys()], ref })
}

/** 只有完整名称可作为声明目标，分支只负责选值。 */
export function tokenTarget(name: string): Token {
  const entry = byName.get(name)
  const target = entry?.ref.deref()
  assert(target && entry?.match === undefined, `实例样式需要完整的 Token 名称：${name}`)
  return target
}

/** 完整名称直接调用来源，分支名把单个结果交给同一来源的指定条件。 */
export function tokenByName(name: string): ((choice: TokenChoice, fallback?: JSSValuable) => JSSValue) | undefined {
  const entry = byName.get(name)
  const source = entry?.ref.deref()
  if (!source) return undefined
  const match = entry?.match
  if (match === undefined) return source
  return (choice, fallback) => {
    assert(!isChoiceMap(choice), `分支 ${name} 只接受一个样式值。`)
    return source({ [match]: choice }, fallback)
  }
}
