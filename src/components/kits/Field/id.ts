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
 * 为控件或候选列表创建不透明 DOM ID；普通局域网 HTTP 同样可用。
 *
 * 128 位随机值只用于节点关联，不要求 UUID 格式或安全来源。
 */
export function createFieldElementId() {
  return `uikit-${crypto.getRandomValues(new Uint32Array(4)).join('-')}`
}

/**
 * 读取最近 Field 的控件身份来源。没有所属 Field 时返回 undefined。
 */
export function useFieldId() {
  return useController(Field)?.id
}

/**
 * 领取控件 ID 并交付持续读取的来源。显式声明优先，包括显式 undefined。
 * 没有声明时采用调用方提供的缺省来源，ID 列表按 Piv 的字符串规则合成。
 */
export function createFieldId(props: Pick<PivProps, 'id'>, fallback?: PivProps['id']) {
  /** 创建时是否已经声明控件身份。 */
  const hasId = untrack(() => 'id' in props)
  const id = state(() => {
    const value = hasId ? val(props.id) : val(fallback)
    return value == null ? undefined : String(value)
  })
  // 转交剩余声明前领取身份，避免同一个 id 落在容器和控件两个原生节点上。
  untrack(id.accessor)
  return id
}
