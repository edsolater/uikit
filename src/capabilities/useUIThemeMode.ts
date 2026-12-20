/**
 * 页面级明暗主题切换。
 *
 * 将浅色、深色或跟随系统的选择同步到文档根元素。
 *
 * 让组件样式和浏览器原生控件共用页面配色。
 */
import { createEffect, onCleanup, onMount, createState } from '@/foundation'
import { createElementAttributeMarker } from '@/capabilities/browser/element/attribute-marker/create'
import { useDOMRegisterer } from '@/capabilities/browser/dom/registration/hook'

export type UIThemeMode = 'light' | 'dark' | 'system'

const themeSwitchingStyleId = 'uikit-theme-switcher'
const themeSwitchingStyleText = `
:root[data-is-theme-switching='true'],
:root[data-is-theme-switching='true'] *,
:root[data-is-theme-switching='true'] *::before,
:root[data-is-theme-switching='true'] *::after {
  transition: none !important;
}
`

function resolveUIThemeMode(mode: UIThemeMode, media: MediaQueryList) {
  return mode === 'system' ? (media.matches ? 'dark' : 'light') : mode
}

/**
 * 切换前短暂抑制过渡，把当前明暗主题写入根元素的 data-theme。
 * 跟随系统时 color-scheme 允许两种配色，手动选择时固定为所选配色。
 * @param mode - 浅色、深色或跟随系统
 * @param root - 写入主题的根元素
 * @param markThemeSwitching - 切换时短暂标记根元素
 */
function applyGlobalUIThemeMode(
  mode: UIThemeMode,
  root: HTMLHtmlElement,
  markThemeSwitching: () => void,
) {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const resolvedTheme = resolveUIThemeMode(mode, media)

  markThemeSwitching()
  root.dataset.theme = resolvedTheme
  root.style.colorScheme = mode === 'system' ? 'light dark' : resolvedTheme
}

/**
 * 同步页面主题，跟随系统时监听配色变化。
 * @param initialMode - 首次使用的主题（默认浅色）
 * @returns 可切换的主题状态
 * @example
 * useUIThemeMode('system') // 跟随系统切换明暗
 */
export function useUIThemeMode(initialMode: UIThemeMode = 'light') {
  const themeMode = createState<UIThemeMode>(initialMode)
  const root =
    typeof document === 'undefined'
      ? undefined
      : (document.documentElement as HTMLHtmlElement)
  const themeSwitchingMarker =
    root === undefined
      ? { mark: () => undefined, cleanup: () => undefined }
      : createElementAttributeMarker({
          element: root,
          attributeName: 'data-is-theme-switching',
          removeAfterFrames: 2,
        })
  const themeSwitchingStyleRegisterer = useDOMRegisterer({
    id: themeSwitchingStyleId,
    tagName: 'style',
    target: 'head',
    setup: styleElement => {
      styleElement.textContent = themeSwitchingStyleText
    },
  })

  // 使用主题切换时才挂载保护样式，无需让所有页面都加载。
  onMount(() => {
    if (root === undefined) {
      return
    }

    themeSwitchingStyleRegisterer.register()
    return themeSwitchingStyleRegisterer.unregister
  })

  // 将主题模式同步到根节点
  createEffect(themeMode, mode => {
    if (typeof window === 'undefined' || root === undefined) {
      return
    }

    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const applyTheme = () =>
      applyGlobalUIThemeMode(mode, root, themeSwitchingMarker.mark)

    applyTheme()

    /*
     * 只有“跟随系统”模式需要监听系统主题变化。
     * 显式 light / dark 模式下，重复注册监听只会增加维护噪音。
     */
    if (mode !== 'system') {
      return
    }

    media.addEventListener('change', applyTheme)
    return () => media.removeEventListener('change', applyTheme)
  })

  // 退出时移除根节点的配色设置
  onCleanup(() => {
    if (root === undefined) {
      return
    }

    root.style.removeProperty('color-scheme')
    root.removeAttribute('data-theme')
    themeSwitchingMarker.cleanup()
  })

  return themeMode
}
