/**
 * Kit 样式属性的输入归一。
 *
 * 将调用方的美元前缀属性与显式 $styleConfig 合成一份配置，显式声明优先。
 *
 * 组件可以单独读取所需样式。只取列宽时，其余字段的 getter 不会因此求值或被订阅。
 */
import { val, type Val } from '@/foundation'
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
 * 通过读取视图跟随快捷字段的增删，配置容器自身不参与字段聚合。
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
   * 取得当前待聚合的属性名，保留动态展开输入的字段形状。
   */
  const styleKeys = () => Reflect.ownKeys(props).filter(isStyleKey)
  /**
   * 判断是否需要合成配置入口；只询问入口是否存在时，无须收集全部快捷字段。
   */
  const hasStyleKey = () => Reflect.ownKeys(props).some(isStyleKey)
  /**
   * 在实际读取时取得配置，保留整体配置替换及字段来源的更新。
   */
  const read = (key: string | symbol) => {
    if (isStyleKey(key)) return undefined
    /** 普通属性直接交付原值；没有快捷字段时，显式配置的 Source 也保留原身份。 */
    const value = Reflect.get(props, key)
    if (key !== '$styleConfig') return value
    /** 需要归入配置的当前快捷字段。 */
    const keys = styleKeys()
    if (keys.length === 0) return value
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
    keys.forEach((field, order) => {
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
      (key in props || (key === '$styleConfig' && hasStyleKey())),
    ownKeys: () => {
      /** 原声明字段名单，既保留普通键顺序，也能判断是否需要配置入口。 */
      const originalKeys = Reflect.ownKeys(props)
      /** 组件可枚举到的字段；快捷样式只通过 $styleConfig 出现。 */
      const keys = originalKeys.filter(key => !isStyleKey(key))
      if (keys.length < originalKeys.length && !keys.includes('$styleConfig'))
        keys.push('$styleConfig')
      return keys
    },
    getOwnPropertyDescriptor: (_, key) => {
      if (isStyleKey(key)) return
      /** 普通字段继承原有可枚举性；仅由快捷字段合成的入口没有原描述符。 */
      const descriptor = Reflect.getOwnPropertyDescriptor(props, key)
      if (!descriptor && !(key === '$styleConfig' && hasStyleKey()))
        return
      return {
        configurable: true,
        enumerable: descriptor?.enumerable ?? true,
        get: () => read(key),
      }
    },
  })
}
