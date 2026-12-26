/**
 * 菜单卡片的可用行宽。
 *
 * 短命令也为行尾的分支提示留出空间。
 *
 * 限制长命令的行宽，让名称和提示在卡片内折行。
 */
import { rules, size } from '@/style-system'

rules('.Menu-card', size({ minInlineSize: 'min(11rem, 40dvw)', maxInlineSize: 'min(32rem, 92dvw)' }))
