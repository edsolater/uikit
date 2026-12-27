/**
 * 命令菜单的滚动范围和菜单项反馈。
 *
 * 给当前项加底色，降低禁用项的对比度。
 *
 * 真实焦点留在菜单正文，键盘和指针靠同一处高亮辨认当前位置。
 */
import {
  rules,
  size,
  space,
  boundary,
  paint,
  clickable,
  baseRadius,
  brandColorTheme,
  colorMix,
  token,
} from '@/style-system'

rules('[data-plugin~="menu-body"]', [
  size({ maxBlockSize: '50dvh' }),
  { 'overflow': 'auto', 'overscroll-behavior': 'contain' },
])

/** 当前层的菜单项宿主。 */
const item = '[data-plugin~="menu-item"]'

/** 菜单项是否为本层当前位置，默认 0，当前项为 1。 */
const current = token(0, { name: 'menu-current', address: item })

/** 菜单项能否执行命令，默认 0，禁止执行时为 1，仍允许导航到该项。 */
const disabled = token(0, { name: 'menu-disabled', address: item })

rules(item, [
  space({ padding: '0.4em 0.75em' }),
  boundary({ radius: baseRadius }),
  paint({
    bg: current(colorMix([brandColorTheme, 0.2], 'transparent'), 'transparent'),
  }),
  clickable({
    cursor: disabled('not-allowed', 'pointer'),
    opacity: disabled(0.55, 1),
    userSelect: 'none',
  }),
  { display: 'block' },
])
