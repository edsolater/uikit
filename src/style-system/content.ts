/**
 * JSS 内容与表达式的消费协议。
 *
 * 定义广义生命周期、子内容解析与纯内容表达式的输出边界。
 *
 * 让编译器消费对象能力，同时让内容组织工具保持自身职责。
 */
import {
  assert,
  isObjectLike,
  isArray,
  isFunction,
  isNullish,
} from '@edsolater/fnkit'
import type { ConditionPath } from './condition'
import type { JSSKey } from './key'
import type { Rules } from './rule'
import type { JSSStyleNode, ASTController } from './compiler/contracts'

/**
 * 输出节点时取得已经编译的子内容。
 * @param content - 需要输出的子内容
 * @returns CSS 文本，无需输出时为 undefined
 */
export type JSSContentResolver = (content: unknown) => string | undefined

/** 对象被扫描到时的声明位置。 */
export interface JSSContentContext {
  /** 本次编译的源 Rules。 */
  root: Rules
  /** 当前声明的完整条件地址。 */
  conditionPath: ConditionPath
  /** 当前声明的目标；无目标时省略。 */
  key?: JSSKey
}

/** 一次实际访问的内容、声明角色和规则来源。 */
export type JSSScanContext = JSSContentContext & JSSCompileContext

/** 一次声明角色访问的输入快照；node 保留可改写的原节点引用。 */
export interface JSSCompileContext {
  node: JSSStyleNode
  /** 此次通知的内容对象；嵌套内容各自取得自己的输入身份。 */
  input: JSSContent
  /** 本次编译的不透明稳定身份，供消费者保存私有状态。 */
  session: object
  conditionPath: ConditionPath
  key: JSSKey | undefined
  content: unknown
  role: 'declaration-key' | 'declaration-content'
}

/** 内容协议的能力字段；实际内容至少提供其中一种处理或输出能力。 */
export interface JSSContentProtocol {
  /** 按需 Rules 中需要独立保留的内容，可显式声明资源身份。 */
  resourceIdentity?: string | symbol
  /** 每次访问该对象时通知，包含同一位置跨编译波的重访。 */
  onScan?: (context: JSSScanContext, ast: ASTController) => void
  /**
   * 首次扫描时提供编译规则。
   * @param context - 本次编译的上下文
   * @returns 需要加入的规则，可省略
   */
  onFirstScan?: (context: JSSContentContext) => Rules | void
  /** 最早执行 onCompile 的编译波，省略为第 0 波。 */
  compileWaveIndex?: number
  /**
   * 同一对象每次编译只通知一次；
   * 通过 Controller 操作内容与队列，不使用返回值。
   * @param context - 当前编译上下文
   * @param ast - 用于改写输出节点的接口
   */
  onCompile?: (context: JSSCompileContext, ast: ASTController) => void
  /** 随本对象一起编译的依赖内容。 */
  dependencies?: unknown[]
  /**
   * 输出 CSS 文本。
   * @param resolve - 读取已编译的子内容
   * @returns CSS 文本，无需输出时为 undefined
   */
  toCSSString?: (resolve?: JSSContentResolver) => string | undefined
}

/** 至少具有一种实际内容能力的对象；与 isJSSContent 的识别范围一致。 */
export type JSSContent = JSSContentProtocol &
  (
    | Required<Pick<JSSContentProtocol, 'onCompile'>>
    | Required<Pick<JSSContentProtocol, 'onScan'>>
    | Required<Pick<JSSContentProtocol, 'onFirstScan'>>
    | Required<Pick<JSSContentProtocol, 'toCSSString'>>
    | Required<Pick<JSSContentProtocol, 'dependencies'>>
  )

/** 声明、计算或状态可读取的值，函数延迟到编译位置求值。 */
export type JSSValue = string | number | JSSContent | (() => JSSValue) | undefined

/**
 * 只组织自身依赖与 CSS 输出的表达式；
 * 不承担消费位置、AST 操作或资源定义。
 */
export interface Expression extends JSSContentProtocol {
  dependencies: unknown[]
  /**
   * 输出 CSS 文本。
   * @param resolve - 读取已编译的子内容
   * @returns CSS 文本，无需输出时为 undefined
   */
  toCSSString(resolve?: JSSContentResolver): string | undefined
  onFirstScan?: never
  onScan?: never
  onCompile?: never
  compileWaveIndex?: never
  resourceIdentity?: never
}

/**
 * 连接依赖内容和输出方法，构造自身没有编译或激活行为的 Expression。
 * @param toCSSString - 生成样式文本
 * @param dependencies - 依赖列表，原始输入可变时传函数在编译位置收集
 * @returns 可供编译器解析的表达式
 */
export function createJSSContent(
  toCSSString: (resolve: JSSContentResolver) => string | undefined,
  dependencies: unknown[] | (() => unknown[]) = [],
): Expression {
  const output = (resolve = primitiveToCSSString) => toCSSString(resolve)
  return typeof dependencies === 'function'
    ? {
        get dependencies() {
          return dependencies()
        },
        toCSSString: output,
      }
    : { dependencies, toCSSString: output }
}

/**
 * 直接输出无需编译的标量。
 * @param input - 待输出的值
 * @returns 样式文本，依赖内容等待编译位置解析
 */
function primitiveToCSSString(input: unknown): string | undefined {
  return typeof input === 'string' || typeof input === 'number'
    ? String(input)
    : undefined
}

/**
 * 判断内容对象是否提供 onCompile 方法，接受继承方法及可调用内容对象。
 * @param input - 待检查的内容
 * @returns 是否能执行内容编译
 */
export const hasJSSContentOnCompileMethod = (
  input: unknown,
): input is JSSContent & Required<Pick<JSSContent, 'onCompile'>> =>
  isObjectLike(input) && 'onCompile' in input && isFunction(input.onCompile)

/**
 * 判断内容对象是否公开 CSS 输出方法。
 * @param input - 待检查的内容
 * @returns 是否能输出 CSS
 */
export const hasJSSContentOutput = (
  input: unknown,
): input is JSSContent & Required<Pick<JSSContent, 'toCSSString'>> =>
  isObjectLike(input) && 'toCSSString' in input && isFunction(input.toCSSString)

/**
 * 判断内容对象是否提供 onFirstScan 方法，不激活资源。
 * @param input - 待检查的内容
 * @returns 是否提供首次扫描回调
 */
export const hasJSSContentOnFirstScanMethod = (
  input: unknown,
): input is JSSContent & Required<Pick<JSSContent, 'onFirstScan'>> =>
  isObjectLike(input) && 'onFirstScan' in input && isFunction(input.onFirstScan)

/** 判断对象是否提供逐次扫描回调。 */
export const hasJSSContentOnScanMethod = (
  input: unknown,
): input is JSSContent & Required<Pick<JSSContent, 'onScan'>> =>
  isObjectLike(input) && 'onScan' in input && isFunction(input.onScan)

/**
 * 判断对象是否承担任一种 JSS 内容行为。
 * @param input - 候选对象
 * @returns 是否提供样式内容协议中的任一能力
 */
export const isJSSContent = (input: unknown): input is JSSContent =>
  hasJSSContentOnCompileMethod(input) ||
  hasJSSContentOnScanMethod(input) ||
  hasJSSContentOutput(input) ||
  (isObjectLike(input) &&
    'dependencies' in input &&
    isArray(input.dependencies)) ||
  hasJSSContentOnFirstScanMethod(input)

/**
 * 一项声明贡献及其原编译位置的内容视图；
 * 替换 content 后由组合结果消费新内容。
 */
export interface ContentView extends JSSContentProtocol {
  content: unknown
  dependencies: unknown[]
  /**
   * 输出 CSS 文本。
   * @param resolve - 读取已编译的子内容
   * @returns CSS 文本，无需输出时为 undefined
   */
  toCSSString(resolve?: JSSContentResolver): string | undefined
}

/**
 * 找出内容数据中的表达式与生产函数，嵌套数组保留原始顺序。
 * @param content - 需要展开的内容数据
 * @param active - 当前递归路径上的数组
 * @param depth - 当前嵌套层数
 * @returns 按原顺序收集到的依赖
 * @example
 * contentDependencies([width, [height]]) // 两项都是表达式时，得到 [width, height]
 */
export function contentDependencies(
  content: unknown,
  active = new Set<object>(),
  depth = 0,
): unknown[] {
  assert(depth <= 256, '内容数组嵌套超过上限 256。')
  if (!isArray(content))
    return isJSSContent(content) || isFunction(content) ? [content] : []
  assert(!active.has(content), '内容数组存在循环引用。')
  active.add(content)
  try {
    return content.flatMap(item => contentDependencies(item, active, depth + 1))
  } finally {
    active.delete(content)
  }
}

/**
 * 输出原始内容数据，数组按逗号连接；表达式及函数只读取编译结果。
 * @param content - 要输出的值或数组
 * @param resolve - 读取已编译的依赖
 * @param separator - 同层项目之间的分隔符
 * @param active - 用于发现循环引用的数组集合
 * @param depth - 当前嵌套深度
 * @returns 拼接后的 CSS 文本，内容为空时为 undefined
 * @example
 * contentDataToCSSString(['8px', '12px'], resolve, ' ') // '8px 12px'
 */
export function contentDataToCSSString(
  content: unknown,
  resolve: JSSContentResolver,
  separator = ', ',
  active = new Set<object>(),
  depth = 0,
): string | undefined {
  assert(depth <= 256, '内容数组嵌套超过上限 256。')
  if (isNullish(content)) return undefined
  if (!isArray(content))
    return isJSSContent(content) || isFunction(content)
      ? resolve(content)
      : String(content)
  assert(!active.has(content), '内容数组存在循环引用。')
  active.add(content)
  try {
    const parts = content
      .map(item =>
        contentDataToCSSString(item, resolve, ', ', active, depth + 1),
      )
      .filter(item => item !== undefined)
    return parts.length ? parts.join(separator) : undefined
  } finally {
    active.delete(content)
  }
}

/**
 * 按空格连接一组原始内容，嵌套数组继续使用自身的逗号含义。
 * @param content - 组成同一序列的值
 * @param resolve - 解析依赖的函数
 * @returns 空格分隔的样式文本，内容为空时为 undefined
 */
export function arraySequenceToCSSString(
  content: unknown[],
  resolve: JSSContentResolver,
): string | undefined {
  return contentDataToCSSString(content, resolve, ' ')
}
