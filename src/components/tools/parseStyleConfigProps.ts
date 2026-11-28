/**
 * Kit 样式属性的输入归一。
 *
 * 将调用方的美元前缀属性与显式 $styleConfig 合成一份配置，显式声明优先。
 *
 * 组件可以单独读取所需样式。只取列宽时，其余字段的 getter 不会因此求值或被订阅。
 */
import { untrack, val, type Val } from '@/foundation'
import { isString } from '@edsolater/fnkit'
import {
  styleConfigOrigins,
  type StyleConfigFieldOrigin,
} from './styleConfigShortcuts'

/** 调用端从原配置值域取得美元前缀属性，规范化 Props 与 Controller 不增加别名字段。 */
export type StyleConfigInputProps<Props> = '$styleConfig' extends keyof Props
  ? Props & NonNullable<Val<Props['$styleConfig']>>
  : Props

/**
 * 将美元前缀属性归入组件声明的配置入口，普通属性保持原值与身份。
 * 显式配置自身可枚举的字段优先，包括值为 undefined 的同名字段。可枚举符号也保留，字段 Source 由消费者读取。
 * 初始化时确定快捷字段，字段值及显式配置继续从原声明读取。
 *
 * @example
 * const props = parseStyleConfigProps({ $gap: '1rem', $styleConfig: { $gap: '2rem' } })
 * props.$styleConfig // { $gap: '2rem' }
 */
export function parseStyleConfigProps<Props extends object>(
  props: Props,
): Props {
  /**
   * 判断属性是否属于仅在调用入口使用的样式别名。
   */
  const isStyleKey = (key: PropertyKey): key is `$${string}` =>
    isString(key) && key.startsWith('$') && key !== '$styleConfig'
  /**
   * 收齐本次实例的快捷字段名；配置值更新时沿用它们的声明顺序。
   */
  const inputKeys = untrack(() => Reflect.ownKeys(props))
  const styleKeys = inputKeys.filter(isStyleKey)
  /** 本层向下交付的字段名单：所有快捷声明共用一个配置入口。 */
  const exposedKeys = inputKeys.filter(key => !isStyleKey(key))
  if (styleKeys.length && !exposedKeys.includes('$styleConfig')) exposedKeys.push('$styleConfig')
  /**
   * 在实际读取时取得配置，保留整体配置替换及字段来源的更新。
   */
  const read = (key: string | symbol) => {
    if (isStyleKey(key)) return undefined
    /** 普通属性直接交付原值；没有快捷字段时，显式配置的 Source 也保留原身份。 */
    const value = Reflect.get(props, key)
    if (key !== '$styleConfig') return value
    if (styleKeys.length === 0) return value
    /** 显式配置可以整体替换，因此从当前 Source 取得字段名单。 */
    const explicit = val(value)
    /** 消费者读取的配置视图，字段仍从各自的原始声明取值。 */
    const config = {}
    /** 字符串字段的声明来源和层内顺序，供样式快捷写法判定覆盖关系。 */
    const origins = new Map<string, StyleConfigFieldOrigin>()
    /**
     * 把一个字段接到它的声明来源。显式同名字段即使值为 undefined，也接管该位置。
     */
    function expose(source: object, field: PropertyKey) {
      Object.defineProperty(config, field, {
        enumerable: true,
        configurable: true,
        get: () => Reflect.get(source, field),
      })
    }
    styleKeys.forEach((field, order) => {
      origins.set(field, { source: 0, order })
      expose(props, field)
    })
    if (explicit != null) {
      /** 显式配置中字符串字段的次序；可枚举符号字段同样交给消费者。 */
      let order = 0
      for (const field of Reflect.ownKeys(explicit)) {
        if (!Object.prototype.propertyIsEnumerable.call(explicit, field)) continue
        if (isString(field)) origins.set(field, { source: 1, order: order++ })
        expose(explicit, field)
      }
    }
    return Object.defineProperty(config, styleConfigOrigins, { value: origins })
  }
  return new Proxy({} as Props, {
    get: (_, key) => read(key),
    has: (_, key) =>
      !isStyleKey(key) &&
      (key in props || (key === '$styleConfig' && styleKeys.length > 0)),
    ownKeys: () => exposedKeys,
    getOwnPropertyDescriptor: (_, key) => {
      if (isStyleKey(key)) return
      /** 普通字段继承原有可枚举性；仅由快捷字段合成的入口没有原描述符。 */
      const descriptor = Reflect.getOwnPropertyDescriptor(props, key)
      if (!descriptor && !(key === '$styleConfig' && styleKeys.length > 0))
        return
      return {
        configurable: true,
        enumerable: descriptor?.enumerable ?? true,
        get: () => read(key),
      }
    },
  })
}
