/**
 * State 的属性与调用代理。
 *
 * 显式调用时执行当前函数，让普通属性持续返回 State，支持空值属性链，保留实例和插件成员。
 *
 * 业务可以直接传递 data.label，省去逐层 val 和取属性的计算函数。
 */
import { callableObjectSymbol, createCallableProxy, hasProperty, isFunction, isString } from '@edsolater/fnkit'
import { getOwner, runWithOwner } from 'solid-js'
import { isState, StateCore } from './core'
import { registerStateProxy } from './state-proxy-cache'
import { val, type Val } from './tools/val'

/** 从空父值读取任何已声明的字段，完成值都为 undefined。 */
type MissingField<T> = Extract<T, null | undefined> extends never ? never : undefined

/** 对象和数组提供字段节点，实例和插件成员优先。 */
type PropertyStates<T, PluginMembers, Value = NonNullable<T>> =
  [Value] extends [never] ? unknown : Value extends object ? {
    [K in keyof Value as K extends string | number
      ? K extends keyof StateCore | keyof Object | keyof PluginMembers ? never : K
      : never]-?: State<Val<Value[K]> | MissingField<T>>
  } : unknown

/** 只有必定为函数的完成值才允许直接调用，可选函数先 val 再判断。 */
type StateCall<T> = 0 extends 1 & T ? unknown
  : [T] extends [never] ? unknown
  : [T] extends [infer F extends (...args: never[]) => unknown] ? F : unknown

/**
 * 属性写入转交父节点，调用时保留当前函数的参数和返回类型。
 *
 * 不要对 State 使用 Object.freeze、Object.seal、Object.preventExtensions，
 * 也不要定义不可配置属性。它们限制对象的属性结构，不能表达响应式值是否允许写入。
 * State 的写入权限由 set 决定。这些对象操作不属于 State 支持的能力。
 */
export type State<T, PluginMembers = unknown> = StateCore<T> & PluginMembers & PropertyStates<T, PluginMembers> & StateCall<T>

/** 永久缺值的节点；普通字符串字段和数组下标都继续指向它自身。 */
type UndefinedState = StateCore<undefined> & { readonly [property: string]: UndefinedState }

/** 需要以原实例为接收者的 Core 方法，getter 和插件成员沿用自身语义。 */
const coreMethods = new Set(
  Object.values(Object.getOwnPropertyDescriptors(StateCore.prototype))
    .map(descriptor => descriptor.value)
    .filter(isFunction),
)

/**
 * 保存函数节点不读来源。调用时读取最新函数，原样传递参数和结果。
 * 所有节点共用 FNKit 的空函数取得调用能力。不能为单个实例锁定这个共享目标，
 * 因此不支持冻结、密封、禁止扩展或定义不可配置属性。插件直接扩展各自的实例。
 * 通过父节点调用属性方法时以当前父值为接收者，其他调用沿用现场接收者。
 * isFunction 判断当前值的身份时会读取来源，isCallable 只判断原生调用能力。
 * 让 data.label 直接返回持续跟随父值的 State，可直接传给组件。
 * 对象字段、数组索引与 length 均返回 State；字符串长度使用 val(text).length。
 * createState 返回时接入本能力；取得属性节点或切片不求值，读取或消费切片时才计算。
 * 多个组件读取 data.label 时共用一个字段节点和它对父值的订阅。实例或插件的同名成员优先。
 * 父值或中间字段为空时，属性链仍返回 State，完成值为 undefined，随后继续跟随父值更新。
 * undefinedState 是永久缺值的只读快捷方式：普通属性链复用自身，不建子节点，set 立即抛错。
 * 属性 set 通过父节点登记更新，复制本层对象或数组，保留既有值和切片。
 *
 * @example
 * const save = createState(() => (text: string) => text.length)
 * save('内容') // 2，调用时才读取函数。
 * @example
 * const data = createState(() => ({ label: '待处理' }))
 * const label = data.label // State<string>，此时尚未执行来源函数。
 * label === data.label // true
 * <Text>{label}</Text> // 组件实际读取时才计算，可随父值更新。
 * data.set({ label: '已完成' })
 * val(label) // '已完成'，此前取得的节点继续跟随。
 * label.set('待核对')
 * val(data).label // '待核对'，属性写入经过父节点。
 * @example
 * const items = createState([{ label: '待处理' }])
 * items[0].label // State<string>，跟随当前索引对应的对象。
 * items.length // State<number>，跟随数组长度。
 * const text = createState('正文')
 * val(text).length // 2；字符串 State 不提供 text.length。
 */
export function createStateProxy<T>(instance: StateCore<T>, parent?: StateCore): State<T> {
  /** 缓存属性节点与父实例共享生命周期，不归首次读取它的子作用域。 */
  const owner = getOwner()

  /** 保留已交给消费者的字段节点，让同一路径下次仍能取到它。 */
  let propertyStates: Map<PropertyKey, StateCore> | undefined

  /** 已固定原实例接收者的 StateCore 方法。 */
  let boundCoreMethods: Map<PropertyKey, (...args: any[]) => any> | undefined

  /** 首次访问后即可供 val 直接查找，以后读取字段无需重复登记。 */
  let registered = false

  /** FNKit 只共享调用目标。属性、插件和读取索引始终属于各自的实例。 */
  const proxy = createCallableProxy(instance, {
    /**
     * 按调用现场执行最新函数，未就绪与业务异常直接交给调用方。
     */
    apply(_target, receiver, args) {
      /** 对象方法可以读取原生字段和私有成员，独立回调仍接收调用现场的 this。 */
      const context = parent && receiver === parent ? val(parent) : receiver
      return Reflect.apply(val(proxy) as Function, context, args)
    },

    /**
     * 保留实例和插件成员，其余普通属性交付可持续读取的 State 节点。
     */
    get(target, property, receiver) {
      if (property === callableObjectSymbol) return !isFunction(val(proxy))

      if (!registered) {
        registerStateProxy(proxy, target)
        registered = true
      }

      /** 字段已被使用后，实例或原型仍可接管同名成员，后续访问应看到新成员。 */
      const field = propertyStates?.get(property)
      if (field && !(property in target)) return field

      if (Object.hasOwn(target, property)) return Reflect.get(target, property, receiver)

      if (hasProperty(target, property)) {
        /** 继承的成员，Core getter 通过原实例读取私有状态。 */
        const member = Reflect.get(target, property, instance)
        if (!coreMethods.has(member)) return member
        /** 重复访问交付同一个已绑定的方法。 */
        const cached = boundCoreMethods?.get(property)
        if (cached) return cached

        /** 普通方法直接绑定私有字段所属实例；链式 set 把实例结果换回公开代理。 */
        const bound = property === 'set'
          ? (...args: any[]) => {
            const result = Reflect.apply(member, instance, args)
            return result === instance ? proxy : result
          }
          : member.bind(instance)
        boundCoreMethods ??= new Map()
        boundCoreMethods.set(property, bound)
        return bound
      }

      /** 未声明的 Symbol 不代表数据属性。 */
      if (!isString(property)) return undefined

      // undefinedState 的永久空值快速路径直接返回自身；普通暂空 State 仍需子节点跟随更新。
      if (Object.is(instance, undefinedCore)) return proxy

      /** 仅为实际访问过的属性建立节点，读取节点时才消费父值。 */
      propertyStates ??= new Map()
      /** 读取跟随父值，写入交给父节点的属性 State。 */
      const node = runWithOwner(owner, () => createStateProxy(new StateCore({
        compute: instance,
        sideEffect: (value: any) => value?.[property],
      }), proxy))
      /** 将属性更新合入父值，保持相对更新惰性及链式返回。 */
      node.set = dispatch => {
        proxy.set((previous: any) => {
          /** 新的父值，旧对象与既有切片保持原样。 */
          const next = Array.isArray(previous) ? previous.slice() : { ...previous }
          next[property] = !isState(dispatch) && isFunction(dispatch) ? dispatch(val(previous?.[property])) : dispatch
          return next
        })
        return node
      }
      propertyStates.set(property, node)
      return node
    },
  })

  /** 属性节点的公开类型，不改变 StateCore 的实例定义。 */
  return proxy as State<T>
}

/** 使用真实 State 的读取、切片和等待协议，写入在登记前立即失败。 */
const undefinedCore = new StateCore<undefined>({ sideEffect: undefined })
undefinedCore.set = () => { throw new TypeError('undefinedState 是只读状态，无法写入') }

/**
 * 永久缺值的只读快捷方式，普通属性链复用自身，避免创建子节点；set 立即抛错。
 * @example
 * undefinedState.items[0].label === undefinedState // true
 * val(undefinedState.items[0].label) // undefined
 */
export const undefinedState = createStateProxy(undefinedCore) as UndefinedState
