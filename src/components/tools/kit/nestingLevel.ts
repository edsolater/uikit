import { useKitInstance, type KitInstanceNode } from './kitContext'
import type { ComponentIdentity } from './controller'

/** 由同定义祖先推导，或显式指定当前层级。 */
export type NestingLevel<Explicit extends number = number> = 'auto' | Explicit

export interface NestingLevelState {
  maxNestingLevel?: number
  nestingLevel?: number
}

/** 在同定义的 Kit 核心中读取并登记最终层级，供后代自动推导。 */
export function useNestingLevel(component: ComponentIdentity, level: NestingLevel = 'auto'): number {
  const current = useKitInstance()
  if (current?.component !== component) {
    throw new Error('useNestingLevel 必须在传入的 Kit 组件自身的渲染中调用。')
  }

  const resolvedLevel = level === 'auto'
    ? (findAncestorNestingLevel(component, current.parent) ?? 0) + 1
    : level
  current.nestingLevel = Math.min(resolvedLevel, current.maxNestingLevel ?? Infinity)
  return current.nestingLevel
}

/** 读取最近且已经登记层级的同定义祖先。 */
export function useAncestorNestingLevel(component: ComponentIdentity): number | undefined {
  return findAncestorNestingLevel(component, useKitInstance()?.parent ?? null)
}

function findAncestorNestingLevel(component: ComponentIdentity, parent: KitInstanceNode | null): number | undefined {
  for (let node = parent; node; node = node.parent) {
    if (node.component === component && node.nestingLevel !== undefined) return node.nestingLevel
  }
}
