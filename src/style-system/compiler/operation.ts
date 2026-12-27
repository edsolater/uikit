/** 声明准备操作由编译器在访问当前位置时执行，可与同一声明的其他内容共享求值。 */
import { createJSSContent, type JSSCompileContext, type JSSValue, type JSSValuable } from '../content'
import type { ASTController } from './contracts'

/**
 * 编译操作按声明共享生产器的读取结果。
 * @param context - 当前编译的位置和内容
 * @param controller - 调整节点及其归属的控制器
 * @param resolveValue - 按当前声明求值的读取函数
 */
type CSSPreparation = (
  context: JSSCompileContext,
  controller: ASTController,
  resolveValue: (value: JSSValuable) => JSSValuable,
) => void
const operations = new WeakMap<object, CSSPreparation>()

/**
 * 创建由编译准备阶段推进的内部 AST 操作，不使用对象生命周期回调重试。
 * @param prepare - 编译时接收声明上下文和队列控制器
 * @returns 在编译期执行的样式操作
 */
export function cssOperation(prepare: CSSPreparation): JSSValue {
  const operation = createJSSContent(() => undefined)
  operations.set(operation, prepare)
  return operation
}

/**
 * 查找编译 CSS 前要做的准备工作。
 * @param input - 要编译的样式内容
 * @returns 登记的操作，没有准备工作时为 undefined
 */
export const cssPreparation = (input: object) => operations.get(input)

/**
 * 判断内容是否是编译操作，准备回调仅由编译器读取。
 * @param input - 待声明的内容
 * @returns 是否已登记准备回调
 */
export const isCSSOperation = (input: object) => operations.has(input)
