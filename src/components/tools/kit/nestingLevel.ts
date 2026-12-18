import { useKitInstance, type KitInstanceNode } from './kitContext'
import type { ComponentIdentity } from './controller'

/** 由同定义祖先推导，或显式指定当前层级。 */
export type NestingLevel<Explicit extends number = number> = 'auto' | Explicit

export interface NestingLevelState {
  maxNestingLevel?: number
  nestingLevel?: number
}

/**
 * 在同定义的 Kit 核心中读取并登记最终层级，供后代自动推导。
 * @param component - 用于识别同类祖先的定义
 * @param level - 省略或传 auto 时比最近的同类祖先深一级，没有记录就从 1 开始
 * @returns 当前层级，显式指定时也受组件层级上限约束
 * @example
 * useNestingLevel(Heading, 'auto') // 从同类祖先推导标题层级
 */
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

/**
 * 向上查找同类组件。遇到已登记的层级就返回。
 * @param component - 要查找的组件定义
 * @returns 最近的已登记层级，找不到时为 undefined
 */
export function useAncestorNestingLevel(component: ComponentIdentity): number | undefined {
  return findAncestorNestingLevel(component, useKitInstance()?.parent ?? null)
}

function findAncestorNestingLevel(component: ComponentIdentity, parent: KitInstanceNode | null): number | undefined {
  for (let node = parent; node; node = node.parent) {
    if (node.component === component && node.nestingLevel !== undefined) return node.nestingLevel
  }
}
