/**
 * Checkbox 的二态选项排列样式。
 *
 * 将原生勾选框与可点击标题沿行轴对齐，并提供统一间隔。
 *
 * 使选项组合直接具备可读的默认形态，标题和控件仍保留各自语义。
 */
import { componentName } from './Checkbox.prop'
import {
  rules,
  elevation,
  size,
  space,
  contentLayout,
  clickable,
  token,
  accentColorTheme,
  controlOpacity,
} from '@/style-system'
rules(`.${componentName}`, [
  space({ margin: 0.5 }),
  contentLayout({ display: 'flex', alignItems: 'center', gap: '.5rem' }),
  clickable({ cursor: 'pointer' }),
])

/** 禁用或弱化只改变当前勾选框。 */
const inputOpacity = token(controlOpacity, { name: 'checkbox-input-opacity', address: '.Checkbox-input' })

rules('.Checkbox-input', [
  elevation({ opacity: inputOpacity }),
  size({ width: '1em', height: '1em' }),
  clickable(),
  { 'accent-color': accentColorTheme },
])
