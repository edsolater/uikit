import { useKitInstance, type KitDefinition, type KitInstanceNode } from './kitContext'

/** 由同定义祖先推导，或显式指定当前层级。 */
export type NestingLevel<Explicit extends number = number> = 'auto' | Explicit

export interface NestingLevelState {
  maxNestingLevel?: number
  nestingLevel?: number
}

/** 在同定义的 Kit 核心中读取并登记最终层级，供后代自动推导。 */
export function useNestingLevel(component: KitDefinition, level: NestingLevel = 'auto'): number {
  const current = useKitInstance()
  if (current?.component !== component) {
    throw new Error('useNestingLevel 必须在传入的 Kit 组件自身的渲染中调用。')
  }

  const resolvedLevel = level === 'auto' ? nextNestingLevel(current) : level
  current.nestingLevel = Math.min(resolvedLevel, current.maxNestingLevel ?? Infinity)
  return current.nestingLevel
}

/** 从当前实例的父级开始，只查询已经登记的同定义祖先。 */
function nextNestingLevel(current: KitInstanceNode): number {
  for (let node = current.parent; node; node = node.parent) {
    if (node.component === current.component && node.nestingLevel !== undefined) {
      return node.nestingLevel + 1
    }
  }
  return 1
}
