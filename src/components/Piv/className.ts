/**
 * 这个文件负责把 Piv 的 class 声明消费到真实 DOM classList。
 * 它不负责创建 DOM、解析 plugin、处理 style、普通 HTML props 或事件。
 * Piv 完成 props 整合后调用这里，保证 class 与其他 DOM 能力走同一条消费路径。
 */
import {
  createRenderEffect,
  onCleanup,
  val,
  type MayArraySource,
  type Source,
} from '@/foundation'
import { mapArray } from '@/foundation'
import {
  isObject,
  isArray,
  isTruthy,
  type Booleanable,
  type MayArray,
  type Stringable,
  toArray,
} from '@edsolater/fnkit'

/** 一条 class 声明，可以是 token、token 列表或按 Source 条件启用的 token 对象。 */
export type ClassNameAtom =
  | Stringable
  | MayArray<Stringable>
  | { [classname: string]: Source<Booleanable> }

/** 一份完整 class 声明；外层 Source 可以整体替换其中的 token 或 token 列表。 */
export type ClassNameList = MayArraySource<ClassNameAtom>

/**
 * 消费整合后的 class 声明，并响应式维护真实 DOM classList。
 * @param element - 接收类名的元素
 * @param readClassNameList - 读取各层类名声明
 * @example
 * consumeClassName(element, () => 'active') // 加上 active 类
 */
export function consumeClassName(
  element: Element,
  readClassNameList: () => ClassNameList | undefined,
) {
  /** 每个 token 当前由多少条声明持有，单条声明中的重复文字只算一次贡献。 */
  const tokenCounts = new Map<string, number>()

  mapArray(
    () => toArray(val(readClassNameList())).filter(isTruthy),
    // 为每条声明单独记录它贡献的类名
    atom => {
      /** 等待新值时保留这条声明已添加的类名，撤销声明时再移除。 */
      let ownedTokens: Set<string> | undefined
      onCleanup(() => {
        if (ownedTokens) removeClassTokens(element, tokenCounts, ownedTokens)
      })
      createRenderEffect(
        () => resolveClassTokens(val(atom)),
        // 只增删发生变化的类名
        tokens => {
          /** 只调整实际增减的 token，不删除再添加仍然持有的类名。 */
          const nextTokens = new Set(tokens)
          if (ownedTokens) removeClassTokens(element, tokenCounts, ownedTokens, nextTokens)
          addClassTokens(element, tokenCounts, nextTokens, ownedTokens)
          ownedTokens = nextTokens
        },
      )
      return atom
    },
  )
}

/**
 * class 字符串按空白拆成 token；对象形式按条件决定 token 是否存在。
 * @param classAtom - 类名字符串或条件对象
 * @returns 当前生效的类名集合
 */
function resolveClassTokens(classAtom: ClassNameAtom | undefined): string[] {
  if (!classAtom) {
    return []
  }

  if (isObject(classAtom) && !isArray(classAtom)) {
    return Object.entries(classAtom).flatMap(([classString, condition]) =>
      val(condition) ? splitClassTokens(classString) : [],
    )
  }

  return toArray(classAtom).flatMap(item => splitClassTokens(String(item)))
}

/**
 * 按空白拆分类名。
 * @param className - 一次声明的一个或多个类名
 * @returns 按原顺序排列的类名，只有空白时为空数组
 */
function splitClassTokens(className: string) {
  return className.match(/\S+/g) ?? []
}

/**
 * 登记本来源新增的 token；其他来源已经持有时只增加计数，不重复写入 classList。
 * @param element - 接收类名的元素
 * @param tokenCounts - 各类名的引用次数
 * @param tokens - 本轮类名
 * @param existingTokens - 本来源已有的类名
 * @example
 * addClassTokens(element, tokenCounts, tokens, existingTokens) // 新增类名首次出现时写入 DOM
 */
function addClassTokens(
  element: Element,
  tokenCounts: Map<string, number>,
  tokens: Set<string>,
  existingTokens?: Set<string>,
) {
  for (const token of tokens) {
    if (existingTokens?.has(token)) continue
    const count = tokenCounts.get(token) ?? 0
    if (count === 0) {
      element.classList.add(token)
    }
    tokenCounts.set(token, count + 1)
  }
}

/**
 * 只释放本来源不再持有的 token；最后一个来源退出时才从 classList 移除。
 * @param element - 要更新的元素
 * @param tokenCounts - 各类名的引用次数
 * @param tokens - 原有类名
 * @param retainedTokens - 本轮仍需保留的类名
 * @example
 * removeClassTokens(element, tokenCounts, tokens, retainedTokens) // 最后一个来源退出才移除类名
 */
function removeClassTokens(
  element: Element,
  tokenCounts: Map<string, number>,
  tokens: Set<string>,
  retainedTokens?: Set<string>,
) {
  for (const token of tokens) {
    if (retainedTokens?.has(token)) continue
    const count = tokenCounts.get(token)
    if (count == null) {
      continue
    }

    if (count > 1) {
      tokenCounts.set(token, count - 1)
      continue
    }

    tokenCounts.delete(token)
    element.classList.remove(token)
  }
}
