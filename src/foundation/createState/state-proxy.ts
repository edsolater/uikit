/**
 * State 的属性代理。
 *
 * 让值对象的普通属性也返回 State，保留实例和插件成员。
 *
 * 业务可以直接传递 data.label，省去单独编写取属性的计算函数。
 */
import { hasProperty, isFunction } from '@edsolater/fnkit'
import { StateCore } from './core'
import type { Val } from './read'
import { createState } from './tools/createState'

/** 普通属性对应的 State 类型；实例和插件占用的名称不参与转换。 */
type PropertyStates<T, PluginMembers> = T extends object ? {
  [K in keyof T as K extends string | number
    ? K extends keyof StateCore | keyof Object | keyof PluginMembers ? never : K
    : never]-?: State<Val<T[K]>>
} : unknown

/** 可直接取得属性 State 的公开状态；属性节点的 set 不回写父对象。 */
export type State<T, PluginMembers = unknown> = StateCore<T> & PluginMembers & PropertyStates<T, PluginMembers>

/**
 * 让 data.label 直接返回持续跟随父值的 State，可直接传给组件。
 * createState 在返回实例时接入本能力；取得属性节点不求值，val、slice 或组件消费时才计算。
 * 重复访问复用同一节点；实例和插件已有的成员保持原用途。
 *
 * @example
 * const data = createState(() => ({ label: '待处理' }))
 * const label = data.label // State<string>，此时尚未执行来源函数。
 * label === data.label // true
 * <Text>{label}</Text> // 组件实际读取时才计算，可随父值更新。
 * data.set({ label: '已完成' })
 * val(label) // '已完成'，此前取得的节点继续跟随。
 */
export function createStateProxy<T>(instance: StateCore<T>): State<T> {
  /** 属性名对应的已创建 State 节点。 */
  let propertyStates: Map<string, StateCore<any>> | undefined

  /** 已固定原实例接收者的 StateCore 方法。 */
  let boundCoreMethods: Map<PropertyKey, (...args: any[]) => any> | undefined

  /** 业务取得的公开 State，普通属性访问返回属性节点。 */
  const proxy = new Proxy(instance, {
    /**
     * 保留实例和插件成员，其余普通属性交付可持续读取的 State 节点。
     */
    get(instance, property, receiver) {
      /** 实例与插件成员优先，Core 普通方法适配原实例接收者。 */
      if (hasProperty(instance, property)) {
        /** 自有箭头及插件成员使用公开接收者；Core 原型成员使用原实例。 */
        const isOwnMember = Object.hasOwn(instance, property)

        /** 当前访问的实例或插件成员。 */
        const member = Reflect.get(instance, property, isOwnMember ? receiver : instance)

        /** 只有 Core 的普通方法需要私有字段接收者，getter 返回的函数保持原样。 */
        const isCoreMethod = !isOwnMember &&
          Object.getOwnPropertyDescriptor(StateCore.prototype, property)?.value === member

        if (!isCoreMethod || !isFunction(member)) return member
        boundCoreMethods ??= new Map()
        if (!boundCoreMethods.has(property)) {
          boundCoreMethods.set(property, (...args) => {
            /** Core 方法的结果，只有 set 需要维持公开代理的链式身份。 */
            const result = Reflect.apply(member, instance, args)

            return property === 'set' && result === instance ? proxy : result
          })
        }
        return boundCoreMethods.get(property)
      }

      /** 未声明的 Symbol 不代表数据属性。 */
      if (typeof property !== 'string') return undefined

      /** 仅为实际访问过的属性建立节点，读取节点时才消费父值。 */
      propertyStates ??= new Map()
      if (!propertyStates.has(property)) propertyStates.set(property, createState(instance, (value: any) => value[property]))
      return propertyStates.get(property)
    },
  })

  /** 属性节点的公开类型，不改变 StateCore 的实例定义。 */
  return proxy as State<T>
}
