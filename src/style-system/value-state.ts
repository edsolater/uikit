/** Atom 与 Token 共用的状态输入、条件解析与归一。 */
import {
  assert,
  hasProperty,
  isArray,
  isFunction,
  isString,
} from '@edsolater/fnkit'
import { isJSSContent, type JSSValuable } from './content'
import {
  isOmittableState,
  isStateCondition,
  type StateCondition,
  type StateConditionInput,
} from './state-condition'
import { resolveStateCondition } from './state-condition-registry'

/**
 * 状态固定值或根据所属定义的基础内容产生结果的规则。
 * @param base - 所属定义的基础内容
 * @returns 当前状态下的值
 */
export type ValueStateRule = JSSValuable | ((base: JSSValuable) => JSSValuable)

/** 参数入口归一后的内部状态表；定义状态使用 ValueStateInput 对象或条目。 */
export type ValueState = Map<StateCondition, ValueStateRule>

/** 状态对象、条件条目及其任意层级的可迭代组合。 */
export type ValueStateInput =
  | Record<string, ValueStateRule>
  | readonly [StateConditionInput, ValueStateRule]
  | Iterable<ValueStateInput>

/**
 * 跳过值为 undefined 的条目后解析条件。重复条件保留首次出现的位置，采用最后一个值。
 * @param source - 对象、条件条目或可迭代的状态集合
 * @param owner - 发生输入错误时标明定义来源
 * @returns 按上述顺序保存条件和对应值的状态表
 * @example
 * parseValueState({ hover: '8px' }, 'Atom') // 将悬停快捷名解析为主体选择器
 */
export function parseValueState(source: ValueStateInput, owner: 'Token' | 'Atom'): ValueState {
  const states = new Map<string, [StateCondition, ValueStateRule]>()
  for (const [inputCondition, rule] of stateEntries(source)) {
    if (rule === undefined) continue
    assert(
      isString(inputCondition) || isStateCondition(inputCondition),
      `${owner} 状态条件必须是快捷名、CSS 条件字符串或 StateCondition。`,
    )
    const resolved = resolveStateCondition(inputCondition)
    assert(
      isString(rule) ||
        typeof rule === 'number' ||
        isJSSContent(rule) ||
        isFunction(rule),
      `${owner} 状态必须是可编译内容或状态回调。`,
    )
    if (rule === 'omit')
      assert(
        isOmittableState(resolved),
        `${owner} 的 omit 状态必须使用同一主体的选择器。`,
      )
    states.set(resolved.header, [resolved, rule])
  }
  return new Map(states.values())
}

/**
 * 递归展开状态组合，条件与规则的二元组始终作为一个条目保留。
 * @param source - 可能嵌套的状态配置
 * @returns 逐项给出条件和对应规则的迭代器
 * @example
 * Array.from(stateEntries(source)) // 展开为条件与规则的配对
 */
function* stateEntries(
  source: ValueStateInput,
): Generator<readonly [StateConditionInput, ValueStateRule]> {
  if (isArray(source) && source.length === 2 && (isString(source[0]) || isStateCondition(source[0]))) {
    yield [source[0], source[1]]
  } else if (hasProperty(source, Symbol.iterator)) {
    for (const child of source as Iterable<ValueStateInput>)
      yield* stateEntries(child)
  } else {
    yield* Object.entries(source)
  }
}
