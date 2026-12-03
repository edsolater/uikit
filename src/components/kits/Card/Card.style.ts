/**
 * Card 的默认块排版。
 *
 * 首尾块外边距由模板根 Block 裁剪，内部排列由调用方组合 Flow 或 Grid。
 *
 * 复用Board材质，不重复定义背景、padding或边界。
 */
import { componentName } from './Card.prop'
import { rules } from '@/style-system'

rules(`.${componentName}`, { 'display': 'flow-root' })
