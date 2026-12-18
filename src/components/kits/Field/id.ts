/**
 * 表单控件与关联节点的身份。
 *
 * 将显式声明或所属字段的来源交给实际控件。
 *
 * 标题和控件由此持续读取同一身份，容器可以继续转交剩余声明。
 */
import { state, untrack, val } from '@/foundation'
import type { PivProps } from '../../Piv/Piv'
import { useController } from '../../tools/kit'
import { Field } from './Field'

/**
 * 生成随机 ID，把控件和标签或候选列表关联起来。普通 HTTP 页面也能用。
 * @returns 带 uikit- 前缀的元素 ID
 */
export function createFieldElementId() {
  return `uikit-${crypto.getRandomValues(new Uint32Array(4)).join('-')}`
}

/**
 * 读取最近一层 Field 的控件 ID。
 * @returns 控件 ID 的来源，没有所属 Field 时为 undefined
 */
export function useFieldId() {
  return useController(Field)?.id
}

/**
 * 创建随输入变化的控件 ID。显式声明优先，包括显式 undefined。
 * 没有声明时采用调用方提供的缺省来源，ID 列表按 Piv 的字符串规则合成。
 * @param props - 控件的显式声明
 * @param fallback - 未指定时用的标识
 * @returns 控件标识的动态来源
 * @example
 * val(createFieldId({ id: 'email' })) // 'email'
 */
export function createFieldId(props: Pick<PivProps, 'id'>, fallback?: PivProps['id']) {
  /** 创建时是否已经声明控件身份。 */
  const hasId = untrack(() => 'id' in props)
  const id = state(
  // 优先使用显式标识，缺省时读取备用值
  () => {
    const value = hasId ? val(props.id) : val(fallback)
    return value == null ? undefined : String(value)
  })
  // 转交剩余声明前领取身份，避免同一个 id 落在容器和控件两个原生节点上。
  untrack(id.accessor)
  return id
}
