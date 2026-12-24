/**
 * Checkbox 的二态选项排列样式。
 *
 * 将原生勾选框与可点击标题沿行轴对齐，并提供统一间隔。
 *
 * 使选项组合直接具备可读的默认形态，标题和控件仍保留各自语义。
 */
import { componentName } from './Checkbox.prop'
import { rules, token, accentColorTheme, baseOpacity, margin } from '@/style-system'
rules(`.${componentName}`, [
  margin(0.5),
  {
    'display': 'flex',
    'gap': '.5rem',
    'align-items': 'center',
    'cursor': 'pointer',
  },
])

/** 勾选控件是 Checkbox 的内部部分，尺寸与禁用反馈由本组件拥有。 */
rules('.Checkbox-input', {
  'width': '1em',
  'height': '1em',
  'accent-color': accentColorTheme,
  'cursor': token('pointer', { name: 'checkbox-input-cursor', state: { disabled: 'not-allowed' } }),
  'opacity': token(baseOpacity, { name: 'checkbox-input-opacity', address: '.Checkbox-input' }),
})
