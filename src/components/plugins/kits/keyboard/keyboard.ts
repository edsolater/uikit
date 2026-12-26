/**
 * 宿主自己的按键方案。
 *
 * 按单键或组合键分派操作，需要临时切换方案时可开启栈。
 *
 * 每个实例独立切换和恢复方案，不接管子控件的键盘事件。
 */
import { createStack, type MayEnum } from '@edsolater/fnkit'
import type { EventCallback } from '../../../Piv/on/event-listeners'
import { createInactivePlugin } from '../../tools/createInactivePlugin'

/** 命中按键的宿主和原生事件。 */
export type KeyboardSample = Pick<Parameters<EventCallback<'keydown'>>[0], 'element' | 'event'>

/**
 * 处理一个按键，默认阻止浏览器执行同一按键的动作。
 * @param sample - 接收按键的宿主和事件
 * @returns 返回 false 表示本次未处理，保留默认行为。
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
type Shortcut = Key | `${CommonModifiers}+${Key}`

/** 提示常用按键，允许其他大小写、修饰键顺序和逗号分隔的多个快捷键。 */
export type KeyboardBindings = Partial<Record<MayEnum<Shortcut>, KeyboardAction>>

/** 宿主获得焦点后使用的基础方案。 */
export interface KeyboardOptions {
  /**
   * 按键名映射到回调。用 + 组合按键，用逗号让多个快捷键共用一个动作。
   * 忽略大小写和修饰键顺序。回调返回 false 时保留浏览器的默认行为。
   * @example
   * const keyboard_ = configPlugin(keyboard, {
   *   keys: { 'ctrl+alt+j, ctrl+alt+left': focusLeftGroup },
   * })
   * const view = <Card use={keyboard_}>编辑器</Card>
   * // 卡片挂载并聚焦后，Ctrl+Alt+J 和 Ctrl+Alt+← 都切换到左侧组。
   */
  keys: KeyboardBindings
  /** 是否允许临时切换整套按键，默认关闭。 */
  stack?: boolean
}

/** 临时方案整体替代上一层，未声明的键不会穿透到旧方案。 */
export interface KeyboardController {
  /**
   * 开启 stack 时用整套临时按键替换当前方案。临时方案未绑定的键不会触发原动作。
   * @param keys - 新的按键方案
   * @example
   * const { plugin: keyboard_, controller } = configPlugin(keyboard, {
   *   stack: true, keys: { escape: closePanel },
   * })
   * const view = <Card use={keyboard_}>编辑面板</Card>
   * // 面板挂载并聚焦后，进入编辑时调用 startEdit，退出时调用 endEdit。
   * const startEdit = () => controller.push({ escape: cancelEdit }) // Esc 只取消编辑。
   * const endEdit = () => controller.pop() // Esc 恢复为关闭面板。
   */
  push(keys: KeyboardBindings): void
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
function shortcut(key: string, modifiers: Pick<KeyboardEvent, 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey'>) {
  const { ctrlKey, shiftKey, altKey, metaKey } = modifiers
  const name = key.toLowerCase()
  return (ctrlKey ? 'ctrl+' : '') + (shiftKey ? 'shift+' : '') + (altKey ? 'alt+' : '')
    + (metaKey ? 'meta+' : '') + (keyNames.get(name) ?? name)
}

// 主键也可以是逗号。先读完修饰键和主键，再消费分隔符，避免把 ctrl+, 拆开。
const bindingPattern = /\s*((?:(?:ctrl|shift|alt|meta|cmd|win)\+)*)(,|[^+,\s]+)\s*(?:,|$)/gy

/**
 * 配置时展开同一动作的多个快捷键，按键时直接查表。
 * @param keys - 基础或临时按键方案
 * @returns 按规范键名索引的回调
 * @example
 * const actions = bindKeys({ 'up, left': previous, 'Alt+Ctrl+J': next })
 * actions.get('left') === previous // true
 * actions.get('ctrl+alt+j') === next // true
 */
function bindKeys(keys: KeyboardBindings) {
  const actions = new Map<string, KeyboardAction>()
  for (const [expression, action] of Object.entries(keys)) {
    if (!action) continue
    for (const [, modifiers, key] of expression.toLowerCase().matchAll(bindingPattern)) {
      const parts = modifiers.split('+')
      const name = shortcut(key, {
        ctrlKey: parts.includes('ctrl'),
        shiftKey: parts.includes('shift'),
        altKey: parts.includes('alt'),
        metaKey: parts.includes('meta') || parts.includes('cmd') || parts.includes('win'),
      })
      actions.set(name, action)
    }
  }
  return actions
}

/**
 * 先匹配实际字符，Shift 将数字或标点改写为其他字符时再按键位查找。
 * @param actions - 当前生效的按键方案
 * @param event - 宿主收到的事件
 * @returns 当前快捷键的动作，未绑定时为 undefined。
 */
function findAction(actions: Map<string, KeyboardAction>, event: KeyboardEvent) {
  const action = actions.get(shortcut(event.key, event))
  if (action || !event.shiftKey) return action
  const key = event.code.startsWith('Digit') ? event.code.slice(5) : punctuation.get(event.code)
  return key ? actions.get(shortcut(key, event)) : undefined
}

/**
 * 在宿主上处理单键和组合键，跳过输入法组合和已取消的事件。
 * 宿主未指定 tabIndex 时设为 0。默认不开栈，开启 stack 后才能临时切换方案。
 * 参见[快捷键计数器](./examples/shortcut-counter.tsx)，演示确认清零时如何切换和恢复按键。
 * @param pluginOptions - 基础按键方案和栈开关
 * @returns 宿主插件和用于切换方案的控制器
 * @example
 * const count = createState(0)
 * const { plugin: keyboard_ } = configPlugin(keyboard, {
 *   keys: {
 *     'up, right': () => { count.set(n => n + 1) },
 *     'shift+up': () => { count.set(n => n + 10) },
 *   },
 * })
 * const view = <Card use={keyboard_}>计数：{count}</Card>
 * // 挂载后用 Tab 聚焦卡片。按 ↑ 或 → 加 1，再按 Shift+↑，计数变为 11。
 */
export const keyboard = createInactivePlugin<KeyboardOptions, KeyboardController>({
  name: 'keyboard',
  // 每次配置只解析一次基础方案，按需保存临时方案。
  pluginCore({ pluginOptions, addProps }) {
    const base = bindKeys(pluginOptions.keys)
    const layers = pluginOptions.stack ? createStack<typeof base>() : undefined
    addProps({
      htmlProps: { tabIndex: (previous?: number) => previous ?? 0 },
      on: {
        keydown: {
          passive: false,
          // 只按当前方案处理宿主自身的按键，子控件保留原有行为。
          callback: ({ element, event }) => {
            if (event.target !== element || event.defaultPrevented || event.isComposing) return
            const action = findAction(layers?.current ?? base, event)
            if (action && action({ element, event }) !== false) event.preventDefault()
          },
        },
      },
    })
    return {
      push: keys => layers?.push(bindKeys(keys)),
      pop() {
        layers?.pop()
      },
    }
  },
})
