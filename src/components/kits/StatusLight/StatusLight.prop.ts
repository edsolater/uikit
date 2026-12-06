/** 状态灯的值、颜色映射与实例控制契约。 */
import type { Source } from '@/foundation'
import { kitPropDefinition, type KitController, type KitProps } from '../../tools/kit'

export const componentName = 'StatusLight'

/** 颜色字符串绘制灯芯。对象可以为同一颜色添加柔和光晕。 */
export type StatusLightAppearance = string | { color: string; glow?: boolean }

export type StatusLightProps = Omit<
  KitProps<{ controller: StatusLightController; domTag: 'span' }>,
  'as' | 'children'
> & {
  status: Source<string | boolean>
  statusColor?: Source<Readonly<Record<string, StatusLightAppearance>> | undefined>
}

const { as: _as, children: _children, ...nodePropDefinition } = kitPropDefinition
export const statusLightPropDefinition = {
  ...nodePropDefinition,
  status: 'source',
  statusColor: 'source',
} as const

export type StatusLightController = KitController<{
  props: StatusLightProps
  propDefinition: typeof statusLightPropDefinition
}>
