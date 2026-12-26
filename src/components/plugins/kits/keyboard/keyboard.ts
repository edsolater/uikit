/**
 * 宿主自己的按键方案。
 *
 * 按单键或组合键分派操作，需要临时切换方案时可开启栈。
 *
 * 每个实例独立切换和恢复方案，不接管子控件的键盘事件。
 */
import { capitalize, createStack, isFunction, type MayEnum } from '@edsolater/fnkit'
import { createEffect, isPending, isState, val, type Source } from '@/foundation'
import type { EventCallback, ListenerDiscriptor } from '../../../Piv/on/event-listeners'
import { configPlugin } from '../../tools/configPlugin'
import { createInactivePlugin } from '../../tools/createInactivePlugin'

/** 命中按键的宿主和原生事件。 */
export type KeyboardSample = Pick<Parameters<EventCallback<'keydown'>>[0], 'element' | 'event'>

/**
 * 处理一个按键，默认阻止浏览器执行同一按键的动作。
 * @param sample - 接收按键的宿主和事件
 * @returns 同步返回 false 时，本插件不取消事件。只有尚未取消的事件才会交给后续绑定。
 */
export type KeyboardAction = (sample: KeyboardSample) => void | false

type Letter = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h' | 'i' | 'j' | 'k' | 'l' | 'm'
  | 'n' | 'o' | 'p' | 'q' | 'r' | 's' | 't' | 'u' | 'v' | 'w' | 'x' | 'y' | 'z'
type Key = Letter | `${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`
  | `f${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19}`
  | 'up' | 'down' | 'left' | 'right' | 'home' | 'end' | 'pageup' | 'pagedown'
  | 'escape' | 'esc' | 'enter' | 'space' | 'tab' | 'backspace' | 'delete' | 'insert'
  | '[' | ']' | ',' | '.' | '/' | ';' | "'" | '\\' | '`' | '-' | '='
type Modifier = 'ctrl' | 'shift' | 'alt' | 'meta' | 'cmd' | 'win'
type CommonModifiers = Modifier | 'ctrl+shift' | 'ctrl+alt' | 'shift+alt' | 'cmd+shift' | 'ctrl+shift+alt'
/** 单键或组合键，允许不同的大小写和修饰键顺序，可用逗号分隔多个快捷键。 */
export type KeyboardKey = MayEnum<Key | `${CommonModifiers}+${Key}`>

/** 操作的快捷键与键盘方案使用相同的按键表达。 */
export type ShortcutKey = KeyboardKey

/** 提示常用按键，允许其他大小写、修饰键顺序和逗号分隔的多个快捷键。 */
export type KeyboardBindings<Action = KeyboardAction> = Partial<Record<KeyboardKey, Action>>

/** 宿主获得焦点后使用的基础方案。 */
export interface KeyboardOptions {
  /**
   * 按键名映射到回调或动作来源。用 + 组合按键，用逗号让多个快捷键共用一个动作。
   * 来源就绪后注册当前函数，等待下一项或清空时暂停绑定。
   * 忽略大小写和修饰键顺序。同表中归一为同一个键时，最后写入的绑定生效。
   * 直接传 undefined 会跳过该项。动态来源清空后不会恢复同表中被覆盖的动作。
   * @example
   * const view = <Card use={keyboard({
   *   shortcuts: { 'ctrl+alt+j, ctrl+alt+left': focusLeftGroup },
   * })}>编辑器</Card>
   * // 卡片挂载并聚焦后，Ctrl+Alt+J 和 Ctrl+Alt+← 都切换到左侧组。
   */
  shortcuts: KeyboardBindings<Source<KeyboardAction | undefined>>
  /** 是否允许临时切换整套按键，默认关闭。 */
  stack?: boolean
}

/** 临时方案整体替代上一层，未声明的键不会穿透到旧方案。 */
export interface KeyboardController {
  /**
   * 开启 stack 时用整套临时按键替换当前方案。临时方案未绑定的键不会触发原动作。
   * @param shortcuts - 新的按键方案
   * @example
   * const { plugin: keyboard_, controller } = configPlugin(keyboard, {
   *   stack: true, shortcuts: { escape: closePanel },
   * })
   * const view = <Card use={keyboard_}>编辑面板</Card>
   * // 面板挂载并聚焦后，进入编辑时调用 startEdit，退出时调用 endEdit。
   * const startEdit = () => controller.push({ escape: cancelEdit }) // Esc 只取消编辑。
   * const endEdit = () => controller.pop() // Esc 恢复为关闭面板。
   */
  push(shortcuts: KeyboardBindings): void
  /**
   * 恢复上一套按键，未开启 stack 或已在基础方案时保持不变。
   */
  pop(): void
}

/** 将浏览器键名和配置里的简写统一到同一套名称。 */
const keyNames = new Map([
  ['arrowup', 'up'], ['arrowdown', 'down'], ['arrowleft', 'left'], ['arrowright', 'right'],
  ['esc', 'escape'], [' ', 'space'],
])

/** Shift 改变输出字符时，用主键区的标点键位查找原键。 */
const punctuation = new Map([
  ['BracketLeft', '['], ['BracketRight', ']'], ['Comma', ','], ['Period', '.'],
  ['Slash', '/'], ['Semicolon', ';'], ['Quote', "'"], ['Backslash', '\\'],
  ['Backquote', '`'], ['Minus', '-'], ['Equal', '='],
])

/**
 * 按固定顺序组合修饰键，使声明顺序不影响精确匹配。
 * @param key - 主键名
 * @param modifiers - 同时按下的修饰键
 * @returns 方案和事件共用的查找键
 */
function normalizeShortcut(key: string, modifiers: Pick<KeyboardEvent, 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey'>) {
  const { ctrlKey, shiftKey, altKey, metaKey } = modifiers
  const name = key.toLowerCase()
  return (ctrlKey ? 'ctrl+' : '') + (shiftKey ? 'shift+' : '') + (altKey ? 'alt+' : '')
    + (metaKey ? 'meta+' : '') + (keyNames.get(name) ?? name)
}

// 主键也可以是逗号。先读完修饰键和主键，再消费分隔符，避免把 ctrl+, 拆开。
const bindingPattern = /\s*((?:(?:ctrl|shift|alt|meta|cmd|win)\+)*)(,|[^+,\s]+)\s*(?:,|$)/gy

/**
 * 将绑定声明中的组合键依次归一，供按键匹配和提示共用。
 * @param expression - 一个组合键或逗号分隔的多个组合键
 * @returns 按声明顺序排列的规范键名
 * @example
 * shortcutNames('Alt+Ctrl+J, Esc') // ['ctrl+alt+j', 'escape']
 */
function shortcutNames(expression: string) {
  return Array.from(
    expression.toLowerCase().matchAll(bindingPattern),
    // 将修饰键别名转换为与浏览器事件一致的按键状态。
    ([, modifiers, key]) => {
      const parts = modifiers.split('+')
      return normalizeShortcut(key, {
        ctrlKey: parts.includes('ctrl'),
        shiftKey: parts.includes('shift'),
        altKey: parts.includes('alt'),
        metaKey: parts.includes('meta') || parts.includes('cmd') || parts.includes('win'),
      })
    },
  )
}

/**
 * 显示一个组合键，沿用 keyboard 的修饰键顺序和别名规则，不注册按键。
 * @param expression - keyboard 的按键声明，多个组合键时只展示首个
 * @returns 供界面显示的提示，未解析到按键时返回空字符串
 * @example
 * formatShortcut('Alt+CTRL+j') // 'Ctrl+Alt+J'
 */
export function formatShortcut(expression: ShortcutKey) {
  const [name] = shortcutNames(expression)
  return name?.split('+').map(capitalize).join('+') ?? ''
}

/** 同一条表达式中的多个键名共用当前动作。 */
interface ActionBinding {
  /** 来源等待、清空或释放时没有可调用的动作。 */
  current?: KeyboardAction
}

/**
 * 动作就绪后才注册，同步按键处理只接触已经取得的函数。
 * @param source - 由基础方案交付的异步或响应式动作
 * @returns 随来源更新的绑定，等待期间 current 为 undefined
 * @example
 * const binding = followAction(Promise.resolve(save))
 * // Promise 兑现且响应式更新完成后，binding.current === save。
 */
function followAction(source: Source<KeyboardAction | undefined>): ActionBinding {
  const binding: ActionBinding = {}
  createEffect(
    // State 等待新请求时仍有上次完成值，此时不能继续触发旧动作。
    () => isPending(() => val(source)) ? undefined : val(source),
    // 只登记已就绪的函数。来源变化或作用域销毁时，先撤销上一次登记。
    action => {
      if (!isFunction(action)) return
      binding.current = action
      return () => { binding.current = undefined }
    },
  )
  return binding
}

/**
 * 配置时展开同一动作的多个快捷键，按键时直接查表。
 * @param shortcuts - 基础或临时按键方案
 * @returns 按规范键名索引的普通函数或动态绑定
 * @example
 * const actions = bindKeys({ 'up, left': previous, 'Alt+Ctrl+J': next })
 * actions.get('left') === previous // true
 * actions.get('ctrl+alt+j') === next // true
 */
function bindKeys(shortcuts: KeyboardOptions['shortcuts']) {
  const actions = new Map<string, KeyboardAction | ActionBinding>()
  for (const [expression, source] of Object.entries(shortcuts)) {
    if (!source) continue
    const binding = !isState(source) && isFunction(source) ? source : followAction(source)
    for (const name of shortcutNames(expression)) actions.set(name, binding)
  }
  return actions
}

/**
 * 先匹配实际字符，Shift 将数字或标点改写为其他字符时再按键位查找。
 * @param actions - 当前生效的按键方案
 * @param event - 宿主收到的事件
 * @returns 当前快捷键的动作，未绑定时为 undefined。
 */
function findAction(actions: Map<string, KeyboardAction | ActionBinding>, event: KeyboardEvent) {
  // 普通函数直接返回，动态绑定只取已就绪的动作。
  const lookup = (key: string) => {
    const binding = actions.get(normalizeShortcut(key, event))
    return typeof binding === 'function' ? binding : binding?.current
  }
  const action = lookup(event.key)
  if (action || !event.shiftKey) return action
  const key = event.code.startsWith('Digit') ? event.code.slice(5) : punctuation.get(event.code)
  return key ? lookup(key) : undefined
}

/**
 * 两个入口都在同一层接入键盘能力，交换位置后宿主仍能找到按键声明。
 * @param pluginOptions - 本实例的基础按键方案和栈开关
 * @returns 带有 keyboard 身份的插件及本实例的临时方案控制器
 * @example
 * const bindings_ = configPlugin(keyboardBindings, { shortcuts: { enter: confirm } })
 * addProps({ use: bindings_ }) // 宿主聚焦时按 Enter 执行确认。
 */
const keyboardBindings = createInactivePlugin<KeyboardOptions, KeyboardController>({
  name: 'keyboard',
  // 每次配置只解析一次基础方案，按需保存临时方案。
  pluginCore({ pluginOptions, addProps }) {
    const base = bindKeys(pluginOptions.shortcuts)
    const layers = pluginOptions.stack ? createStack<typeof base>() : undefined
    const keydown: ListenerDiscriptor<'keydown'> = {
      passive: false,
      // 前项已处理的按键不再分派，子控件保留原有行为。
      callback: ({ element, event }) => {
        if (event.target !== element || event.defaultPrevented || event.isComposing) return
        const action = findAction(layers?.current ?? base, event)
        if (action && action({ element, event }) !== false) event.preventDefault()
      },
    }
    addProps({
      htmlProps: { tabIndex: (previous?: number) => previous ?? 0 },
      // Dode 按声明身份保留监听。重新合并时交付新的外层声明，按当前 use 顺序挂接各键盘实例。
      get on() { return { keydown } },
    })
    return {
      push: shortcuts => layers?.push(bindKeys(shortcuts)),
      pop() {
        layers?.pop()
      },
    }
  },
})

/**
 * 在宿主上处理单键和组合键，跳过输入法组合和已取消的事件。
 * 宿主未指定 tabIndex 时设为 0。默认不开栈，开启 stack 后才能临时切换方案。
 * 参见[快捷键计数器](./examples/shortcut-counter.tsx)，演示确认清零时如何切换和恢复按键。
 * @param pluginOptions - 基础按键方案和栈开关
 * @returns 宿主插件和用于切换方案的控制器
 * @example
 * const count = createState(0)
 * const view = <Card use={keyboard({
 *   shortcuts: {
 *     'up, right': () => { count.set(n => n + 1) },
 *     'shift+up': () => { count.set(n => n + 10) },
 *   },
 * })}>计数：{count}</Card>
 * // 挂载后用 Tab 聚焦卡片。按 ↑ 或 → 加 1，再按 Shift+↑，计数变为 11。
 */
export const keyboard = createInactivePlugin<KeyboardOptions, KeyboardController>({
  name: 'keyboard',
  // 键盘方案的使用方可以通过控制器切换同一实例的按键表。
  pluginCore({ pluginOptions, addProps }) {
    const bindings_ = configPlugin(keyboardBindings, pluginOptions)
    addProps({ use: bindings_ })
    return bindings_.controller
  },
})

/** 为一个明确指定的操作绑定快捷键。 */
export interface ShortcutOptions {
  /** 与 keyboard 的 shortcuts 使用相同的键名。 */
  key: ShortcutKey
  /**
   * 宿主自身聚焦且按键匹配时调用当前函数。同步返回 false 且未取消事件时，后续绑定可以继续尝试。
   * use 函数收到的 props 是最终属性的 Promise 代理，配置时不能同步取值。
   * 可直接传 props.onClick 的来源，待普通动作就绪后注册。监听描述对象和数组不参与按键处理。
   */
  action: Source<KeyboardAction | undefined>
}

/**
 * 为宿主上的一个操作增加键盘触发方式。按键匹配、焦点范围和取消规则沿用 keyboard。
 * 同键的独立插件按 use 声明顺序尝试。动作未就绪、已清空或同步返回 false 时轮到下一项。
 * 首个处理成功的动作阻止默认行为。已取消的事件不再触发后续快捷键。
 * @param pluginOptions - 快捷键和要执行的动作
 * @returns 可交给宿主 use 的插件配置结果
 * @example
 * const view = <Card use={shortcut({ key: 'ctrl+alt+j', action: duplicate })}>旅行清单</Card>
 * // 卡片自身聚焦时按 Ctrl+Alt+J，执行一次 duplicate。
 * @example
 * // props 是 Promise 代理，配置时只传递字段，不能同步取值。
 * const view = <Button onClick={save} use={props => shortcut({ key: 'ctrl+s', action: props.onClick })}>保存</Button>
 * // 按钮自身聚焦时按 Ctrl+S，执行当前的保存动作。动作尚未就绪时该绑定放行。
 */
export const shortcut = createInactivePlugin<ShortcutOptions, object>({
  name: 'shortcut',
  // 单个操作交给同一套按键方案处理。
  pluginCore({ pluginOptions: { key, action }, addProps }) {
    addProps({ use: configPlugin(keyboardBindings, { shortcuts: { [key]: action } }) })
    return {}
  },
})
