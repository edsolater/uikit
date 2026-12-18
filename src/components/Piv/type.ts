/**
 * 这个文件只放 base 层共享的基础类型工具。
 * 它不负责 Piv 运行逻辑、DOM 写入语义或组件 props 设计。
 * 如果某个类型只服务单一 helper，应优先就近放在对应 helper 文件里。
 */

import type { MayArray } from '@edsolater/fnkit'
import type { Accessor } from '@/foundation'

export type Accessable<T> = T | Accessor<T>
/** 可以传单个值或列表。每项可以是值或读取函数，也允许缺值。 */
export type AccessablePropValueWrapper<T> = MayArray<Accessable<T | undefined>>
