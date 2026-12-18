/**
 * 按需把来源转成 State。默认复用已有节点，需要独立写入时用 createState。
 */
import { callableObjectSymbol, createCallableProxy, hasProperty, isFunction, isString } from '@edsolater/fnkit'
import { getOwner, runWithOwner } from 'solid-js'
import { val, type Val } from './val'
import type { ComputeValue } from './createState'
import { isState, StateCore, registerState } from '../core'

/** 来源转换后的值类型，函数返回的函数仍作为数据。 */
type StateValue<S> = S extends StateCore ? Val<S> : S extends (...args: never[]) => infer Value ? Val<Value> : Val<S>

/** 补默认值后的完成值类型。 */
type Defaulted<S, D> = Exclude<Val<S>, null | undefined> | StateValue<D>

/**
 * 取得可读写的 State，传已有节点时默认复用。
 * 对象可用 data.label，数组可用 items[0] 和 items.length；字符串长度用 val(text).length。
 * @param input - 原值、来源或计算函数
 * @param sideEffect - 处理计算结果并返回新值
 * @param options - 缺值时补 defaultValue，启用 writeThrough 时优先写回来源
 * @returns 复用或新建的 State
 */
export function state<S extends StateCore>(input: S): S

/**
 * 按来源的当前值计算。来源更新时，下次读取再算。
 * 只追踪来源，转换函数里读到的其他值不会触发重算。
 */
export function state<S, T>(input: S, sideEffect: (value: ComputeValue<S>) => T): State<Val<T>>

/**
 * 补全 null／undefined，函数默认值按需执行。
 */
export function state<S, const D>(input: S, options: { defaultValue: D }): State<Defaulted<StateValue<S>, D>>

/**
 * 将来源转为 State，函数按需计算并跟随依赖。
 * 要保存函数本身，用 state(() => handler)。
 */
export function state<V>(input: () => V, options?: { defaultValue?: never }): State<Val<V>>

/**
 * 根据实际来源解析完成值，支持普通值与函数混合的输入。
 */
export function state<S>(input: S): State<StateValue<S>>

/**
 * 无转换配置时复用已有 State。
 */
export function state<S extends StateCore>(input: S, options: { defaultValue?: never }): S

/** 持续取得当前来源，写入时优先交给来源中的 State。 */
export function state<S>(input: () => S, options: { writeThrough: true;
  /**
   * 写入后通知调用方。
   */
  afterWrite?: () => void
}): State<Val<S>>

/**
 * 将来源转为 State。
 */
export function state<S>(input: S, options: { defaultValue?: never }): State<StateValue<S>>

// 复用已有节点，或按需创建跟踪来源的新节点
export function state(
  input: unknown,
  sideEffectOrOptions?: { defaultValue?: unknown; writeThrough?: true;
    /**
     * 写入后通知调用方。
     */
    afterWrite?: () => void
  } | ((value: any) => unknown),
): StateCore {
  /** 写入选项只在新建来源节点时生效。 */
  const options = typeof sideEffectOrOptions === 'object' ? sideEffectOrOptions : undefined
  const node = isState(input) ? input : exposeState(new StateCore({
    sideEffect: input,
    lazy: true,
    writeThrough: options?.writeThrough,
    afterWrite: options?.afterWrite,
  }))

  if (isFunction(sideEffectOrOptions))
    return exposeState(new StateCore({ compute: node, sideEffect: sideEffectOrOptions, lazy: true }))

  const hasDefaultValue = sideEffectOrOptions && 'defaultValue' in sideEffectOrOptions

  if (hasDefaultValue) {
    return state(
    // 优先读原值，缺值时才跟踪默认来源
    () => {
      const value = val(node)
      if (value != null) return value

      /** 只在缺值时跟踪默认来源。 */
      const defaultValue = sideEffectOrOptions.defaultValue
      return !isState(defaultValue) && isFunction(defaultValue) ? state(defaultValue) : defaultValue
    })
  }

  return node
}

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
 * 让 State 能取字段，也能在当前值是函数时直接调用。取字段不求值，同一路径复用同一个节点。
 * 实例和插件的同名成员优先。父值为空时，字段读作 undefined，父值恢复后继续跟随。
 * 写字段时复制这一层对象或数组，再交给父节点更新。字符串长度用 val(text).length。
 *
 * 调用方法时保留 this。isFunction 会读取当前值，isCallable 只检查能否调用代理。
 * 各实例共用调用目标，不支持冻结、密封、禁止扩展或定义不可配置的属性。
 * @param instance - 提供读写能力的原节点
 * @param parent - 通过父节点调用方法时，用父节点当前值作为 this
 * @returns 支持字段读写和函数调用的代理
 * @example
 * // userCore 是保存用户资料的原节点，当前值为 { name: '小林' }
 * const user = exposeState(userCore)
 * val(user.name) // '小林'
 */
export function exposeState<T>(instance: StateCore<T>, parent?: StateCore): State<T> {
  /** 缓存属性节点与父实例共享生命周期，不归首次读取它的子作用域。 */
  const owner = getOwner()

  /** 已访问过的字段节点，同一路径复用同一个。 */
  let propertyStates: Map<PropertyKey, StateCore> | undefined

  /** 已固定原实例接收者的 StateCore 方法。 */
  let boundCoreMethods: Map<PropertyKey, (...args: any[]) => any> | undefined

  /** 首次访问属性时登记，供 val 重复读取。 */
  let registered = false

  const proxy = createCallableProxy(instance, {
    // 按调用现场执行最新函数，未就绪与业务异常直接交给调用方
    apply(_target, receiver, args) {
      /** 对象方法可以读取原生字段和私有成员，独立回调仍接收调用现场的 this。 */
      const context = parent && receiver === parent ? val(parent) : receiver
      return Reflect.apply(val(proxy) as Function, context, args)
    },

    // 优先读取实例和插件成员，其他字符串属性返回跟随父值的字段节点
    get(target, property, receiver) {
      if (property === callableObjectSymbol) return !isFunction(val(proxy))

      if (!registered) {
        registerState(proxy, target)
        registered = true
      }

      /** _read 和插件成员直接从实例读取，保留调用方的接收者。 */
      if (Object.hasOwn(target, property)) return Reflect.get(target, property, receiver)

      if (hasProperty(target, property)) {
        /** 继承的成员，Core getter 通过原实例读取私有状态。 */
        const member = Reflect.get(target, property, instance)
        if (!coreMethods.has(member)) return member
        /** 已绑定的方法，重复访问时复用。 */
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

      /** 访问属性时才建节点，读取节点时才读父值。 */
      propertyStates ??= new Map()
      const field = propertyStates.get(property)
      if (field) return field

      /** 字段 State（跟随父值更新，写入时交给父节点）。 */
      const node = runWithOwner(owner,
      // 创建首次读取时才计算的属性节点
      () => exposeState(new StateCore({
        lazy: true,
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
export const undefinedState = exposeState(undefinedCore) as UndefinedState
