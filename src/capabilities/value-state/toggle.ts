import { createState, type State } from '@/foundation'

/**
 * 控制开关，支持开启、关闭、切换和重置。
 */
export interface ToggleControl {
  /**
   * 初始值。
   *
   * 用于 reset，也用于外部读取这个 toggle 的默认状态。
   */
  initialValue: boolean

  /**
   * 设置为 true。
   */
  turnOn: () => void

  /**
   * 设置为 false。
   */
  turnOff: () => void

  /**
   * 在 true / false 之间切换。
   */
  toggle: () => void

  /**
   * 恢复到 initialValue。
   */
  reset: () => void
}

export type Toggle = State<boolean>

/**
 * 创建开关。
 * @param initialValue - 初始是否开启（默认关闭）
 * @returns 开关状态和切换方法
 * @example
 * const [visible, control] = createToggle(false)
 * control.turnOn()
 * val(visible) // true
 */
export function createToggle(
  initialValue: boolean = false,
): [toggle: State<boolean>, toggleControl: ToggleControl] {
  const toggle = createState(initialValue)

  const turnOn = () => {
    toggle.set(true)
  }

  const turnOff = () => {
    toggle.set(false)
  }

  const toggleValue = () => {
    toggle.set((currentValue: boolean) => !currentValue)
  }

  const reset = () => {
    toggle.set(initialValue)
  }

  return [
    toggle,
    {
      initialValue,
      turnOn,
      turnOff,
      toggle: toggleValue,
      reset,
    },
  ]
}
