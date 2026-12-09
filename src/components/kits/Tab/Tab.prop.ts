/** 单个标签的呈现和激活协议。 */
import type { Source } from '@/foundation'
import { kitPropDefinition, type KitController, type KitProps } from '../../tools/kit'

/** 标签通过 ID 与面板关联，激活后通知当前选择。 */
export type TabProps = KitProps<{ controller: TabController }> & {
  selected: Source<boolean>
  disabled?: Source<boolean | undefined>
  panelId: Source<string>
  onSelect: () => void
}

export const tabPropDefinition = {
  ...kitPropDefinition,
  selected: 'source',
  disabled: 'source',
  panelId: 'source',
  onSelect: 'tracked-value',
} as const

export type TabController = KitController<{ props: TabProps; propDefinition: typeof tabPropDefinition }>
