/** 数字等宽排版能力。 */
import { rules, contentText } from '@/style-system'

rules(['@layer is', '.is:tabular-num'], contentText({ fontVariantNumeric: 'tabular-nums' }))
