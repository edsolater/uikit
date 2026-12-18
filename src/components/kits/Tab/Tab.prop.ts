/** 单个标签的呈现和激活协议。 */
import { type KitController, type KitProps } from '../../tools/kit'

/** 标签通过 ID 与面板关联，激活后通知当前选择。 */
export type TabProps = KitProps<{
  controller: TabController
  props: {
    /** 必填。当前标签是否选中。 */
    selected: boolean
    disabled?: boolean
    /** 必填。关联面板的标识。 */
    panelId: string
    /** 必填。用户激活标签时通知标签组。 */
    onSelect: () => void
  }
}>

export type TabController = KitController<{ props: TabProps }>
