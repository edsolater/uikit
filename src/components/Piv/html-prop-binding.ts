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
} from '@/foundation'

/** 可直接交给 DOM 的字段值，包含用来清空字段的空值。 */
export type HTMLPropPrimitive = string | number | boolean | null | undefined

/** 所有原始声明均已退出时归还 DOM；来源完成为 undefined 则仍由该来源控制清空。 */
const undeclared = Symbol('undeclared')

/**
 * 一个 HTML 字段的单项声明。
 * 普通值直接覆盖；函数根据前一项结果计算；mergable 只有显式使用时才按空格拼接。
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
 */
export function consumeHTMLProp(
  element: HTMLElement,
  key: string,
  readRecords: () => HTMLPropRecords,
): void {
  /** 本次接管的写入口和 DOM 原值；重新接管时须读取当时的 DOM。 */
  let binding: ReturnType<typeof createDOMPropBinding> | undefined
  onCleanup(() => binding?.restoreValue())
  createRenderEffect(() => readHTMLPropAtom(readRecords(), key), value => {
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
 */
function createDOMPropBinding(
  element: HTMLElement,
  key: string,
): {
  writeValue: (value: HTMLPropPrimitive) => void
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
 */
function createAttributeBinding(element: HTMLElement, key: string) {
  /** 接管前缺失的 attribute 在归还时应移除。 */
  const hadAttribute = element.hasAttribute(key)
  /** 原本存在时需要写回的文本，包括空字符串。 */
  const previousValue = element.getAttribute(key)
  return {
    writeValue: (value: HTMLPropPrimitive) => {
      setAttributeValue(element, key, value)
    },
    restoreValue: () => {
      if (hadAttribute) {
        element.setAttribute(key, previousValue ?? '')
      } else {
        element.removeAttribute(key)
      }
    },
  }
}

/**
 * 捕获元素 property 的原值，归还时写回该值，以保留原生属性的类型与初始状态。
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
 */
function readHTMLPropAtom(
  records: HTMLPropRecords,
  key: string,
): HTMLPropPrimitive | typeof undeclared {
  /** 遇到需要前值的变换时，按最终应用顺序保留相应声明。 */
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
    /** 同层按书写顺序应用的各项；空列表也接管字段。 */
    const items = isArray(value) ? value : [value]
    if (items.length === 0) break
    /** 找到覆盖值后，前面层级的变化不会再影响此字段。 */
    let replaced = false
    for (let itemIndex = items.length - 1; itemIndex >= 0; itemIndex--) {
      /** 本项可能提供起始值，也可能在前值上继续计算。 */
      const item = val(items[itemIndex])
      values.unshift(item)
      if (!isFunction(item) && !(isObject(item) && 'mergable' in item)) {
        replaced = true
        break
      }
    }
    if (replaced) break
  }
  /** 每项的结果作为下一项变换的前值。 */
  let activePrimitive: HTMLPropPrimitive

  for (const htmlValue of values) {
    activePrimitive = parseHTMLPropertyValue(htmlValue, activePrimitive)
  }

  return declared ? activePrimitive : undeclared
}

/**
 * 将一项声明应用到前值。函数接收前值，mergable 显式拼接文本，其余声明提供覆盖值。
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
 * data 和 aria 是 HTML attribute 语义，不参与 DOM property 自动探测。
 */
function isAttributeOnlyKey(key: string) {
  return key.startsWith('data-') || key.startsWith('aria-')
}

/**
 * attribute 的空值语义是移除，false 也按没有该 attribute 处理。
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
 * property 空值语义交给 DOM 自身承接，不在这里模拟 attribute remove。
 */
function setPropertyValue(
  element: HTMLElement,
  key: string,
  value: HTMLPropPrimitive,
) {
  ;(element as unknown as Record<string, HTMLPropPrimitive>)[key] = value
}
