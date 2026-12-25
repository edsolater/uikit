/** 标签组的数据、内容工厂和受控选择协议。 */
import type { JSX, Source } from '@/foundation'
import type { TabProps } from '../Tab/Tab.prop'
import {
  type KitController,
  type KitProps,
} from '../../tools/kit'

export interface TabsItem<Value extends string = string> {
  value: Value
  label: string
  disabled?: boolean
  /** 只给当前标签接入额外能力，沿用 Tab 自身的选择和键盘行为。 */
  use?: TabProps['use']
}

/** 标签值定义选择和面板内容共用的值域。 */
export type TabsProps<Value extends string = string> = KitProps<{
  controller: TabsController<Value>
  props: {
    /** 必填。标签组名称。 */
    label: string | Source<string | undefined>[]
    /** 必填。可切换的标签。 */
    items: readonly TabsItem<Value>[]
    /** 必填。当前选中的标签值。 */
    value: Value
    /** 同时挂载所有面板，切换时仅隐藏非选中项。默认只挂载当前项。 */
    keepMounted?: boolean
    /**
     * 通知选择变化。
     * @param value - 新选中的值
     */
    onChange: (value: Value) => void
    /**
     * 生成标签面板。
     * @param value - 当前标签值
     * @returns 对应的面板内容
     */
    children: (value: Value) => JSX.Element
  }
}>

export type TabsController<Value extends string = string> = KitController<{ props: TabsProps<Value> }>
