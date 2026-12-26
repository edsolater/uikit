/**
 * 菜单卡片的最小行宽。
 *
 * 短命令也为行尾的分支提示留出空间。
 *
 * 窄屏上的子卡片仍可放在父菜单侧面。
 */
import { rules } from '@/style-system'

rules('.Menu-card', {
  'min-inline-size': 'min(11rem, 40dvw)',
})
