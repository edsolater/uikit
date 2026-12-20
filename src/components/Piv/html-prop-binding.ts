/**
 * Piv 单个原生 HTML 字段的绑定。
 *
 * 按声明顺序取得该字段的有效值，写入对应的 attribute 或 property。
 *
 * 所有声明退出时，元素应取回本次接管前的值；稍后重新接管时，保留这期间外部对 DOM 的修改。
 */

import { isArray, isFunction, isObject, isPrimitive, result } from '@edsolater/fnkit'
import {
  createRenderEffect,
  onCleanup,
  val,
  type MayArraySource,
  type Source,
} from '@/foundation'

/** 可直接交给 DOM 的字段值，包含用来清空字段的空值。 */
export type HTMLPropPrimitive = string | number | boolean | null | undefined

/** 所有原始声明均已退出时归还 DOM；来源完成为 undefined 则仍由该来源控制清空。 */
const undeclared = Symbol('undeclared')

/**
 * 根据前一项计算 HTML 字段值。普通值直接覆盖，显式指定 mergable 才按空格拼接。
 * @param prev - 前一项的结果，首项可为空
 * @returns 本项计算出的字段值
 */
export type HTMLPropAtomValue<Raw = HTMLPropPrimitive> =
  Raw | ((prev?: Raw) => Raw) | { mergable: Raw }

/** 一个 HTML 字段的完整动态声明，支持整体 Source、值列表及列表内的单项 Source。 */
export type HTMLPropAtom<Raw = HTMLPropPrimitive> = MayArraySource<
  HTMLPropAtomValue<Raw>
>

/** 同一元素上按声明顺序排列的原生字段记录；具体字段的业务值由元素标签约束。 */
type HTMLPropRecords = Array<Record<string, HTMLPropAtom<unknown> | undefined>>

/**
 * 在任一来源声明此字段时接管 DOM，跟随有效值；最后一个声明退出或作用域结束时归还原值。
 * @param element - 要绑定的元素
 * @param key - 原生字段名
 * @param readRecords - 读取各层原生声明
 * @example
 * consumeHTMLProp(element, 'title', readRecords) // 声明退出后恢复原有标题
 */
export function consumeHTMLProp(
  element: HTMLElement,
  key: string,
  readRecords: () => HTMLPropRecords,
): void {
  /** 本次接管的写入口和 DOM 原值；重新接管时须读取当时的 DOM。 */
  let binding: ReturnType<typeof createDOMPropBinding> | undefined
  onCleanup(() => binding?.restoreValue())
  createRenderEffect(() => readHTMLPropAtom(readRecords(), key),
  // 写入生效值，声明撤销时恢复原值
  value => {
    if (value === undeclared) {
      binding?.restoreValue()
      binding = undefined
    } else {
      binding ??= createDOMPropBinding(element, key)
      binding.writeValue(value)
    }
  })
}

/**
 * 根据 key 决定 attribute 或 property 落点，并记录绑定前的 DOM 值。
 * 动态声明消失时恢复原值，避免把 value 一类 DOMString property 清成字符串 "undefined"。
 * @param element - 绑定目标
 * @param key - 决定写入方式的字段名
 * @returns 写入和恢复原值的方法
 * @example
 * createDOMPropBinding(element, 'title').writeValue('说明') // 设置元素的 title 提示文字
 */
function createDOMPropBinding(
  element: HTMLElement,
  key: string,
): {
  /**
   * 写入 HTML 字段。
   * @param value - 本次生效的值
   */
  writeValue: (value: HTMLPropPrimitive) => void
  /**
   * 恢复写入前的字段值。
   */
  restoreValue: () => void
} {
  if (key.startsWith('attr:')) {
    return createAttributeBinding(element, key.slice(5))
  }

  if (key.startsWith('prop:')) {
    return createPropertyBinding(element, key.slice(5))
  }

  if (isAttributeOnlyKey(key) || !(key in element)) {
    return createAttributeBinding(element, key)
  }

  return createPropertyBinding(element, key)
}

/**
 * 捕获 attribute 的原有状态，恢复时区分原本缺失和原本值为空字符串。
 * @param element - 绑定目标
 * @param key - HTML 属性名
 * @returns 写入和还原属性的方法
 * @example
 * const title = createAttributeBinding(button, 'title')
 * title.writeValue('详情')
 * title.restoreValue() // 恢复原来的 title
 */
function createAttributeBinding(element: HTMLElement, key: string) {
  /** null 与空字符串分别保留原本缺失和已有空值的状态。 */
  const previousValue = element.getAttribute(key)
  return {
    writeValue: (value: HTMLPropPrimitive) => {
      setAttributeValue(element, key, value)
    },
    restoreValue: () => {
      setAttributeValue(element, key, previousValue)
    },
  }
}

/**
 * 捕获元素 property 的原值，归还时写回该值，以保留原生属性的类型与初始状态。
 * @param element - 绑定目标
 * @param key - DOM 属性名
 * @returns 写入和还原原值的方法
 * @example
 * const binding = createPropertyBinding(input, 'value')
 * binding.writeValue('临时值')
 * binding.restoreValue() // 恢复绑定前的值
 */
function createPropertyBinding(element: HTMLElement, key: string) {
  /** 可能来自浏览器默认值，也可能是接管前的外部写入。 */
  const previousValue = (
    element as unknown as Record<string, HTMLPropPrimitive>
  )[key]
  return {
    writeValue: (value: HTMLPropPrimitive) => {
      setPropertyValue(element, key, value)
    },
    restoreValue: () => {
      setPropertyValue(element, key, previousValue)
    },
  }
}

/**
 * 从最后一层声明向前查找，普通值覆盖前面的声明；变换依赖前值时才继续向前读取。
 * 原始 undefined 让位给下层；仍存在的 Source 即使完成为 undefined，或声明为空列表，也可以阻止下层写入。
 * 所有来源均未声明这个字段时返回退出标记，由绑定恢复原 DOM。
 * @param records - 按优先级排列的各层声明
 * @param key - 要找的字段
 * @returns 有效值，没有声明时为 undeclared
 * @example
 * readHTMLPropAtom(records, 'title') // 取最后生效的标题
 */
function readHTMLPropAtom(
  records: HTMLPropRecords,
  key: string,
): HTMLPropPrimitive | typeof undeclared {
  /** 遇到需要前值的变换时，按发现顺序收集相应声明。 */
  const values: HTMLPropAtomValue[] = []
  /** 至少一个来源仍接管此字段，最终值即使为空也要交付 DOM。 */
  let declared = false
  for (let index = records.length - 1; index >= 0; index--) {
    /** 原始声明决定这一层是否接管；需要在读取 Source 完成值前区分。 */
    const atom = records[index][key] as HTMLPropAtom | undefined
    if (atom === undefined) continue
    declared = true
    /** 该层当前交付的值，可以是覆盖值或一组变换。 */
    const value = val(atom)
    // 后面的声明不需要前值时，一个普通值就能决定最终写入结果。
    if (!values.length && isPrimitive(value)) return value
    if (collectAtomLayer(value, values)) break
  }
  /** 逆序收集后倒序应用，保留声明顺序并避免逐项搬移已收集的变换。 */
  let activePrimitive: HTMLPropPrimitive

  for (let index = values.length - 1; index >= 0; index--) {
    activePrimitive = parseHTMLPropertyValue(values[index], activePrimitive)
  }

  return declared ? activePrimitive : undeclared
}

/**
 * 将一项声明应用到前值。函数接收前值，普通值直接覆盖。
 * mergable 仅在前值为真值时用空格连接前后两项，否则直接使用新值。
 * @param newVal - 新声明或变换函数
 * @param oldPrimitive - 前一层的值
 * @returns 应用这项声明后的值
 * @example
 * parseHTMLPropertyValue('新', '旧') // '新'
 */
function parseHTMLPropertyValue(
  newVal: HTMLPropAtomValue,
  oldPrimitive?: HTMLPropPrimitive,
): HTMLPropPrimitive {
  /** 应用本项声明后得到的字段值。 */
  let newPrimitive: HTMLPropPrimitive
  if (isObject(newVal) && 'mergable' in newVal) {
    newPrimitive = oldPrimitive
      ? `${oldPrimitive} ${newVal.mergable}`
      : newVal.mergable
  } else {
    newPrimitive = result(newVal, oldPrimitive)
  }
  return newPrimitive
}
/**
 * 判断是否直接写 HTML 属性，跳过对元素同名字段的检查。
 * @param key - 要写入的属性名
 * @returns 以 data- 或 aria- 开头时为 true
 */
function isAttributeOnlyKey(key: string) {
  return key.startsWith('data-') || key.startsWith('aria-')
}

/**
 * attribute 的空值语义是移除，false 也按没有该 attribute 处理。
 * @param element - 目标元素
 * @param key - HTML 属性名
 * @param value - 要写入的值，空值或 false 表示删除
 */
function setAttributeValue(
  element: HTMLElement,
  key: string,
  value: HTMLPropPrimitive,
) {
  if (value == null || value === false) {
    element.removeAttribute(key)
    return
  }

  element.setAttribute(key, String(value))
}

/**
 * 空值也直接赋给元素属性，由浏览器决定如何处理。
 * @param element - 目标元素
 * @param key - DOM 属性名
 * @param value - 直接赋给属性的值
 */
function setPropertyValue(
  element: HTMLElement,
  key: string,
  value: HTMLPropPrimitive,
) {
  ;(element as unknown as Record<string, HTMLPropPrimitive>)[key] = value
}

/**
 * 逆序收集同层变换，遇到覆盖值或空列表时终止向下读取。
 * @param value - 当前声明解开外层 Source 后的值
 * @param values - 各层按发现顺序累计的变换与起始值
 * @returns 是否已经截断更早的声明
 * @example
 * collectAtomLayer([], values) // 空列表也截断下层
 */
function collectAtomLayer(value: HTMLPropAtomValue | readonly Source<HTMLPropAtomValue>[], values: HTMLPropAtomValue[]) {
  /** 同层按书写顺序应用的各项；空列表也接管字段。 */
  const items = isArray(value) ? value : [value]
  if (items.length === 0) return true
  /** 找到覆盖值后，前面层级的变化不会再影响此字段。 */
  for (let itemIndex = items.length - 1; itemIndex >= 0; itemIndex--) {
    /** 本项可能提供起始值，也可能在前值上继续计算。 */
    const item = val(items[itemIndex])
    values.push(item)
    if (!isFunction(item) && !(isObject(item) && 'mergable' in item)) {
      return true
    }
  }
  return false
}
