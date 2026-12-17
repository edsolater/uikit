/** Kit 接入 Piv 与结构查看的公共字段，业务字段一律按 Source 交付。 */
import { pivPropsDefinition } from '../../Piv/Piv.prop'
import { componentIdentityMarkerDisplayPropsDefinition } from './ComponentIdentityMarker/ComponentIdentityMarker.prop'

/** 子内容延迟到实际渲染位置读取，ref 仅由 Kit 接收。 */
export const commonFields = {
  ...pivPropsDefinition,
  ...componentIdentityMarkerDisplayPropsDefinition,
  children: 'source',
  ref: 'only-through-prop',
} as const
