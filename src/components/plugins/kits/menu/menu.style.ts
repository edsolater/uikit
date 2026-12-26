/**
 * 命令菜单的滚动范围和菜单项反馈。
 *
 * 给当前项加底色，降低禁用项的对比度。
 *
 * 真实焦点留在菜单正文，键盘和指针靠同一处高亮辨认当前位置。
 */
import { baseRadius, brandColorTheme, colorMix, rules, stateCondition, token } from '@/style-system'

rules('[data-plugin~="menu-body"]', {
  'max-block-size': '50dvh',
  'overflow': 'auto',
  'overscroll-behavior': 'contain',
})

const isActive = stateCondition('&[data-active="true"]')
const isDisabled = stateCondition('&[aria-disabled="true"]')

rules('[data-plugin~="menu-item"]', {
  'display': 'block',
  'padding': '0.4em 0.75em',
  'border-radius': baseRadius,
  'user-select': 'none',
  'background-color': token('transparent', {
    name: 'menu-item-background',
    state: { [isActive]: colorMix([brandColorTheme, 0.2], 'transparent') },
  }),
  'opacity': token(1, { name: 'menu-item-opacity', state: { [isDisabled]: 0.55 } }),
  'cursor': token('pointer', { name: 'menu-item-cursor', state: { [isDisabled]: 'not-allowed' } }),
})
