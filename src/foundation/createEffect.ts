/**
 * UIKit 的响应式副作用与生命周期入口。
 *
 * 负责建立响应式动作，以及登记挂载和清理回调，不负责状态存储。
 *
 * 让使用方通过 UIKit 统一接入响应式副作用。
 */
import {
  createEffect as solidCreateEffect,
  createRenderEffect as solidCreateRenderEffect,
  onCleanup as solidOnCleanup,
  onSettled as solidOnMount,
  runWithOwner,
  type EffectOptions,
} from 'solid-js'
import { isArray, isFunction } from '@edsolater/fnkit'
import { val, type Val } from './createState/tools/val'
import { isState, type StateCore } from './createState/core'
import { isPromiseLike } from './createState/promise-like'


/**
 * 根据来源的当前值执行操作。
 * @param value - 本次读取结果
 * @returns 下次执行或退出前的清理函数，可省略
 */
type EffectAction<T> = (value: T) => void | (() => void)
type EffectValues<Sources extends unknown[]> = {
  [Index in keyof Sources]: Val<Sources[Index]>
}

/**
 * 读取并跟踪来源，再执行不收集依赖的动作。
 * 优先传入单个来源，确需多个来源时传入 tuple，计算函数用于前两者不能自然表达的情况。
 * Agent 使用或改写前先看 [Effect 推荐写法与简化示例](./SPEC.md#响应式副作用)，
 * 优先直接传 State 或来源 tuple，避免重复的函数包装与 val 解包。
 * @param source - 单个响应式来源
 * @param action - 根据读取结果执行的动作
 * @param compute - 收集依赖并算出结果
 * @param sources - 一起跟踪的多个来源
 */
export function createEffect<T>(source: StateCore<T>, action: EffectAction<Val<T>>): void
export function createEffect<T>(
  compute: () => T | PromiseLike<T>,
  action: EffectAction<Awaited<T>>,
): void
export function createEffect<const Sources extends unknown[]>(
  sources: Sources,
  action: EffectAction<EffectValues<Sources>>,
): void
export function createEffect<Source>(
  source: Source,
  action: EffectAction<Val<Source>>,
): void
// 跟踪来源变化并执行副作用
export function createEffect(source: unknown, action: EffectAction<any>): void {
  solidCreateEffect(normalizeEffectSource(source), value =>
    cleanupAction(action(value)),
  )
}

/**
 * 在渲染阶段跟踪来源，来源已就绪时默认同步提交首次结果。
 * Agent 先看 [Render Effect 用法](./SPEC.md#渲染阶段的副作用)，优先使用直接来源的简洁写法。
 * @param source - 单个响应式来源
 * @param action - 根据读取结果更新视图
 * @param options - 传给原生渲染副作用的设置
 * @param compute - 收集依赖并算出结果
 * @param sources - 一起跟踪的多个来源
 */
export function createRenderEffect<T>(
  source: StateCore<T>,
  action: EffectAction<Val<T>>,
  options?: EffectOptions,
): void
export function createRenderEffect<T>(
  compute: () => T | PromiseLike<T>,
  action: EffectAction<Awaited<T>>,
  options?: EffectOptions,
): void
export function createRenderEffect<const Sources extends unknown[]>(
  sources: Sources,
  action: EffectAction<EffectValues<Sources>>,
  options?: EffectOptions,
): void
export function createRenderEffect<Source>(
  source: Source,
  action: EffectAction<Val<Source>>,
  options?: EffectOptions,
): void
// 在渲染阶段跟踪来源并执行更新
export function createRenderEffect(
  source: unknown,
  action: EffectAction<any>,
  options?: EffectOptions,
): void {
  solidCreateRenderEffect(
    normalizeEffectSource(source),
    value => cleanupAction(action(value)),
    options,
  )
}

/**
 * 把来源统一成读取函数。
 * @param source - 普通值、State 或读取函数
 * @returns 供 Solid 跟踪的读取入口
 * @example
 * normalizeEffectSource(3)() // 3
 */
function normalizeEffectSource(source: unknown): () => unknown {
  return !isState(source) && isFunction(source)
    ? () => {
        const result = source()
        if (isState(result)) return val(result)
        return isPromiseLike(result) ? Promise.resolve(result) : result
      }
    : isArray(source)
      ? () => source.map(item => val(item))
      : () => val(source)
}

/**
 * 在当前作用域登记清理动作。
 * @param action - 作用域释放或所属计算重新执行前调用
 */
export function onCleanup(action: () => void): void {
  solidOnCleanup(cleanupAction(action))
}

/**
 * 在组件首次渲染后执行一次回调。回调里的读取不会建立响应式依赖。
 * @param action - 挂载后要做的事，可返回清理函数
 */
export function onMount(action: () => void | (() => void)): void {
  solidOnMount(() => cleanupAction(action()))
}

/**
 * 让清理动作脱离原计算执行。
 * @param action - 动作返回的清理函数，可为空
 * @returns 包装后的清理函数，未提供时为空
 */
function cleanupAction(action: () => void): () => void
function cleanupAction(action: void | (() => void)): void | (() => void)
function cleanupAction(action: void | (() => void)): void | (() => void) {
  // 清理时脱离当前作用域，避免把读取的值算作当前计算的依赖。
  return isFunction(action) ? () => runWithOwner(null, action) : action
}
