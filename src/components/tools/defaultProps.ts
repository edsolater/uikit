import { mergeProps } from '@/foundation'
import type { ValidProps } from './type'

/**
 * 合并默认属性，显式 undefined 继续使用对应默认值。
 * @param props - 显式输入
 * @param defaultProps - 未提供值时的备用属性
 * @returns 补上缺省值的属性视图
 */
export function addDefaultProps<T extends ValidProps, const D>(
  props: T,
  defaultProps: D,
): Omit<T, keyof D> & Pick<Required<T>, keyof D & string> {
  return mergeProps(defaultProps, props) as any
}
