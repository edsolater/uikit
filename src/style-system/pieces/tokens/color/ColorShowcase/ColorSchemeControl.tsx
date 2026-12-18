/**
 * 颜色材料展柜的主题切换控件。
 * 提供浅色、深色和跟随系统三个选项，由 useUIThemeMode 更新全局主题。
 */
import { For, val } from '@/foundation'
import { useUIThemeMode, type UIThemeMode } from '@/capabilities'

const themeModeOptions: { value: UIThemeMode; label: string }[] = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
  { value: 'system', label: '跟随系统' },
]

/**
 * 切换颜色预览的明暗主题。
 * @returns 主题选择控件
 * @example
 * <ThemeModeControl /> // 选择模式后切换全局主题
 */
export function ThemeModeControl() {
  const themeMode = useUIThemeMode()

  return (
    <fieldset>
      <legend>模式切换</legend>
      <For each={themeModeOptions}>
        {item => (
          <label>
            <input
              type="radio"
              name="theme-mode"
              checked={val(themeMode) === item.value}
              onChange={() => themeMode.set(item.value)}
            />
            {item.label}
          </label>
        )}
      </For>
    </fieldset>
  )
}
