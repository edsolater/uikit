/**
 * UIKit 基础能力入口。
 *
 * 汇总状态、响应式副作用与上下文能力，不负责业务 hook 的组合。
 *
 * 让上层通过 UIKit 自有契约使用底层运行时。
 */
export * from './createState'
export * from './createEffect'
export { createContext, useContext, type Context } from 'solid-js'
export * from './render'
export { For, Show, capturePosition } from './flow'
export type { JSX } from '@solidjs/web'
export type { Element as JSXElement, Accessor, Component } from 'solid-js'
export { flush } from 'solid-js'

/** Foundation 接入的原生计算与作用域能力。 */
export {
  createMemo,
  getOwner,
  isDisposed,
  isPending,
  runWithOwner,
  untrack,
} from 'solid-js'

export {
  Loading,
  Errored,
  children,
  mapArray,
  createComponent,
  createRoot,
} from 'solid-js'
export { render, insert } from '@solidjs/web'
