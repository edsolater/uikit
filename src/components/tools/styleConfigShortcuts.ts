/**
 * 平铺样式配置的字段与快捷映射解释。
 *
 * 按输入来源、主字段和实际出现顺序选择唯一效果，再调用原字段解释。
 *
 * 让组件只声明快捷映射，不重复实现冲突和覆盖规则。
 */
import { val } from '@/foundation'
import { isCallable } from '@edsolater/fnkit'
import type { StyleConfigHandler } from './styleConfig'

/** 聚合字段的来源信息；来源 0 为直接属性，来源 1 为显式配置。 */
export interface StyleConfigFieldOrigin {
  source: 0 | 1
  order: number
}

/** 只附在新聚合结果上的内部元信息，不参与配置字段枚举。 */
export const styleConfigOrigins = Symbol('样式配置来源与顺序')

/** 配置值不变，元信息只说明当前有效字段最初来自哪一层。 */
type ConfigWithOrigins = Record<string, unknown> & {
  [styleConfigOrigins]?: Map<string, StyleConfigFieldOrigin>
}

/** 绑定层使用已校验的字段定义，不重新推导组件值域。 */
export type StyleConfigDefinition = Partial<
  Record<string, StyleConfigHandler<never> | Record<string, string | undefined>>
>

/**
 * 把启用的简写展开成目标字段，再按定义顺序为每个字段调用一次处理函数。清空的字段跳过。
 * 优先用显式配置。同一来源里，直接指定的值优先，都是简写时取最后一项。
 *
 * @example
 * interpretStyleConfig({
 *   $direction: (value: string) => direction.set(value),
 *   $row: { $direction: 'row' },
 *   $col: { $direction: 'column' },
 * }, { $col: true }) // 把方向设为 column
 * @param definition - 样式字段与效果的对应关系
 * @param config - 本次实例提供的配置
 */
export function interpretStyleConfig(
  definition: StyleConfigDefinition,
  config: ConfigWithOrigins | undefined,
): void {
  if (config === undefined) return
  const selected = selectStyleFields(definition, config)
  for (const [field, declaration] of Object.entries(definition)) {
    if (!isCallable(declaration)) continue
    const candidate = selected.get(field)
    if (candidate?.value !== undefined) declaration(candidate.value as never)
  }
}

/**
 * 将快捷配置和直接声明归入目标字段，保留每个字段优先级最高的来源。
 * @param definition - 可识别的字段和映射
 * @param config - 当前样式配置及声明次序
 * @returns 每个目标字段的最终候选值，包含显式清空
 * @example
 * selectStyleFields(definition, config).get('$direction') // 展开方向简写后选中的声明
 */
function selectStyleFields(definition: StyleConfigDefinition, config: ConfigWithOrigins) {
  const keys = Object.keys(config)
  const origins = config[styleConfigOrigins]
  const selected = new Map<
    string,
    StyleConfigFieldOrigin & { value: unknown; primary: boolean }
  >()
  /**
   * 先看来源优先级。同一层优先用直接指定的值，都是简写时取最后一项。
   * @param target - 实际生效的目标字段
   * @param value - 候选值
   * @param origin - 候选声明的来源
   * @param primary - 是否直接指定目标
   * @example
   * offer(target, value, origin, primary) // 优先保留更明确的声明
   */
  const offer = (
    target: string,
    value: unknown,
    origin: StyleConfigFieldOrigin,
    primary: boolean,
  ) => {
    const previous = selected.get(target)
    if (
      !previous ||
      origin.source > previous.source ||
      (origin.source === previous.source &&
        (primary || (!previous.primary && origin.order > previous.order)))
    ) {
      selected.set(target, { value, primary, ...origin })
    }
  }
  for (const [field, declaration] of Object.entries(definition)) {
    if (declaration === undefined) continue
    if (!(field in config)) continue
    const origin = origins?.get(field) ?? {
      source: 1 as const,
      order: keys.indexOf(field),
    }
    const value = val(config[field])
    if (isCallable(declaration)) {
      if (value !== undefined || origin.source === 1)
        offer(field, value, origin, true)
    } else if (value === true) {
      for (const [target, mappedValue] of Object.entries(declaration)) {
        offer(target, mappedValue, origin, false)
      }
    }
  }
  return selected
}
