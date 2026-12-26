/**
 * Page 的页面主体宽度与留白样式。
 *
 * 约束主体最大宽度并居中，按视口调整边缘留白和区域间隔。
 *
 * 让页面组合直接获得共同的阅读幅面，业务内容只需声明区域结构。
 */
import { componentName } from './Page.prop'
import { rules, size, space, contentLayout, atom, stateCondition, token } from '@/style-system'
import type { StyleConfig } from '../../tools/styleConfig'

/** 选择页面在宽屏是否提供受视口约束的竖向布局。 */
export interface PageStyleConfig {
  $viewport?: boolean
}

const display = token('grid', { name: 'page-display' })
const blockSize = token('auto', { name: 'page-block-size' })
const isNarrow = stateCondition('@media (width < 48rem)')

/** 宽屏为子布局提供明确可用高度；窄屏按内容自然展开。 */
export const pageStyleConfig = {
  // 宽屏时按视口高度纵向排列页面内容
  $viewport: value => {
    if (value) {
      display.set('flex')
      blockSize.set('100dvb')
    }
  },
} satisfies StyleConfig<PageStyleConfig>

rules(`.${componentName}`, [
  size({ width: '100%', minWidth: '0', maxWidth: '80rem' }),
  // 竖排时由块方向的可用空间决定宽度。
  size({ blockSize: atom(blockSize, { [isNarrow]: 'auto' }) }),
  space({ marginInline: 'auto', padding: 'clamp(1rem, 3vw, 2.5rem)' }),
  contentLayout({ display: atom(display, { [isNarrow]: 'grid' }), flexDirection: 'column', gap: '1.5rem' }),
])
