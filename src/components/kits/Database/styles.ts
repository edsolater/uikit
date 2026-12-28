/** 允许当前视图在可用空间内收缩。 */
import { rules, size, space } from '@/style-system'

rules('.Database', [size({ minInlineSize: 0 }), space({ margin: 1 })])
