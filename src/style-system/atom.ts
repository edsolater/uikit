/** 携带生效条件和状态的样式值，由编译器在声明位置展开。 */
import { atomKind, type JSSContentProtocol, type JSSValuable } from './content'
import { parseValueState, type ValueState, type ValueStateInput } from './value-state'

/** 当前用法的换算与原值绑定，不读取业务附加的同名字段。 */
const mapping = Symbol('atomMapping')

/** Atom 直接贡献属性值，没有变量名或独立发布地址。 */
export interface JSSAtom extends JSSContentProtocol {
  readonly kind: typeof atomKind
  readonly default: JSSValuable
  readonly state?: ValueState
  readonly [mapping]?: {
    source: JSSAtom
    /**
     * 换算当前声明使用的分支。
     * @param value - 已选中的原值
     * @returns 当前用法需要的值
     */
    mapValue: (value: JSSValuable) => JSSValuable
  }
}

/**
 * 为样式值附加条件和状态，在每个使用位置参与编译。
 * @param value - 默认值，可用 omit 只发布状态值
 * @param state - 条件与状态值的映射
 * @returns 可直接声明或参与计算的 Atom
 * @example
 * rules('.Button', { opacity: atom(1, { disabled: 'omit' }) })
 */
export function atom(value: JSSValuable, state?: ValueStateInput): JSSAtom {
  return {
    kind: atomKind,
    default: value,
    state: state === undefined ? undefined : parseValueState(state, 'Atom'),
  }
}

/**
 * 为当前用法附加换算，保留默认值和状态回调的原始输入。
 * @param source - 提供默认值与状态的 Atom
 * @param mapValue - 当前用法的分支换算
 * @returns 与原值共用状态选择的 Atom
 */
export function mapAtom(source: JSSAtom, mapValue: (value: JSSValuable) => JSSValuable): JSSAtom {
  return { ...source, [mapping]: { source, mapValue } }
}

/**
 * 同一 Atom 在不同用法下只选一次状态。
 * @param atom - 当前声明使用的 Atom
 * @returns 选择状态时共用的来源
 */
export function atomSource(atom: JSSAtom): JSSAtom {
  return atom[mapping]?.source ?? atom
}

/**
 * 选值结束后才应用当前位置的换算。
 * @param atom - 当前用法
 * @param value - 选中的原值
 * @returns 换算结果，未配置时返回原值
 */
export function atomValue(atom: JSSAtom, value: JSSValuable): JSSValuable {
  return atom[mapping] ? atom[mapping].mapValue(value) : value
}
