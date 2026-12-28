/**
 * 表单控件与关联节点的身份。
 *
 * 将显式声明或所属字段的来源交给实际控件。
 *
 * 控件可以沿用字段标题关联的身份，容器继续转交剩余声明。
 */
import { state, untrack, val } from '@/foundation'
import type { PivProps } from '../../Piv/Piv'
import { useController } from '../../tools/kit'
import { Field } from './Component'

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
 * 创建控件的 ID 来源，默认沿用最近一层 Field 的身份。
 * 创建时已声明 id 就始终使用该声明，即使值为 undefined。转交剩余声明前调用，避免容器也收到 id。
 * @param props - 字段或控件的输入
 * @param fallback - 没有声明 id 时使用的来源。独立字段可以传入自己的标识
 * @returns 随来源更新的 ID，列表按 Piv 规则转成字符串，没有标识时读到 undefined
 * @example
 * val(createFieldId({ id: 'email' })) // 'email'
 */
export function createFieldId(props: Pick<PivProps, 'id'>, fallback: PivProps['id'] = useFieldId()) {
  /** 创建时是否已经声明控件身份。 */
  const hasId = untrack(() => 'id' in props)
  const id = state(
    // 读取显式或缺省身份，按原生控件的 ID 规则转成字符串
    () => {
      const value = hasId ? val(props.id) : val(fallback)
      return value == null ? undefined : String(value)
    },
  )
  // 转交剩余声明前领取身份，避免同一个 id 落在容器和控件两个原生节点上。
  untrack(id.accessor)
  return id
}
