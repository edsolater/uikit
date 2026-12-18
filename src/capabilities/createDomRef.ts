import { createRef } from './createRef'

/**
 * 创建原生元素引用。元素卸载时释放引用。
 * @returns 元素引用和传给 domRef 的接收函数
 */
export function createDomRef<T extends HTMLElement = HTMLElement>() {
  return createRef<T>()
}
