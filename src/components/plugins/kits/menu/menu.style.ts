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
  stateCondition,
  atom,
} from '@/style-system'

rules('[data-plugin~="menu-body"]', [
  size({ maxBlockSize: '50dvh' }),
  { 'overflow': 'auto', 'overscroll-behavior': 'contain' },
])

const isActive = stateCondition('&[data-active="true"]')
const isDisabled = stateCondition('&[aria-disabled="true"]')

rules('[data-plugin~="menu-item"]', [
  space({ padding: '0.4em 0.75em' }),
  boundary({ radius: baseRadius }),
  paint({
    bg: atom('transparent', { [isActive]: colorMix([brandColorTheme, 0.2], 'transparent') }),
  }),
  clickable({
    cursor: atom('pointer', { [isDisabled]: 'not-allowed' }),
    opacity: atom(1, { [isDisabled]: 0.55 }),
    userSelect: 'none',
  }),
  { display: 'block' },
])
