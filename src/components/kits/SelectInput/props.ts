/**
 * SelectInput 的输入与实例控制声明。
 *
 * 组合公共原生声明与本组件业务输入，明确动态来源的消费方式。
 *
 * 让公开契约独立于渲染实现，相关字段和控制声明在同一处维护。
 */
import { type KitProps, type KitController } from '../../tools/kit'
import type { Source } from '@/foundation'
import type { TooltipOptions } from '../../plugins/kits/tooltip/tooltip'
/** 组件统一身份，供创建声明和样式关联引用。 */
export const componentName = 'SelectInput'

/** 候选项以 value 标识选择，label 和 detail 分别呈现主名称与补充内容。 */
export type SelectInputOption = {
  value: string
  label: string
  detail?: string
}
/** 已选值的补充标签及对应说明内容。 */
export type SelectInputTag = {
  label: string
  /** 标签的补充说明，可以是结构化内容。 */
  tooltip: TooltipOptions['content']
}

/** 调用方持有当前页和总体数量；选择器只负责弹层内的翻页交互。 */
export type SelectInputPagination = {
  page: Source<number>
  pageSize: Source<number>
  total: Source<number>
  /**
   * 切换选项页。
   * @param page - 目标页码
   */
  onPageChange: (page: number) => void
  /** 默认单页隐藏；显式 false 时保留页码及禁用的翻页按钮。 */
  hideOnSinglePage?: boolean
}

/** SelectInput 的公共声明与自有业务输入。 */
export type SelectInputProps = KitProps<{
  controller: SelectInputController
  props: {
    /** 必填。当前选中的值。 */
    value: string
    /** 必填。候选项。 */
    options: SelectInputOption[]
    /** 已选值的附加说明，最多显示前三项。 */
    tags?: SelectInputTag[]
    message?: string
    /** 默认可输入搜索；false 时仅选择，不展示无效的搜索入口。 */
    searchable?: boolean
    pagination?: SelectInputPagination
    /**
     * 可搜索时交付查询；只读选择模式不调用。
     * @param query - 用户输入的查询词
     */
    onQuery?: (query: string) => void
    /**
     * 接收选中项。
     * @param option - 用户选中的完整选项
     */
    onSelect: (option: SelectInputOption) => void
    /**
     * 关闭选项面板时通知调用方。
     */
    onClose?: () => void
  }
}>

/** SelectInput 的输入干预入口。 */
export interface SelectInputController extends KitController<{ props: SelectInputProps }> {}
