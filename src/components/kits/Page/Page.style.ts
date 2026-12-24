/**
 * Page 的页面主体宽度与留白样式。
 *
 * 约束主体最大宽度并居中，按视口调整边缘留白和区域间隔。
 *
 * 让页面组合直接获得共同的阅读幅面，业务内容只需声明区域结构。
 */
import { componentName } from './Page.prop'
import { rules, stateCondition, token } from '@/style-system'
import type { StyleConfig } from '../../tools/styleConfig'

/** 选择页面在宽屏是否提供受视口约束的竖向布局。 */
export interface PageStyleConfig {
  $viewport?: boolean
}

const display = token('grid', { name: 'page-display' })
const blockSize = token('auto', { name: 'page-block-size' })
const isNarrow = stateCondition('@media (width < 48rem)')
const responsiveDisplay = token(display, { name: 'page-responsive-display', state: { [isNarrow]: 'grid' } })
const responsiveBlockSize = token(blockSize, { name: 'page-responsive-block-size', state: { [isNarrow]: 'auto' } })

/** 宽屏为子布局提供明确可用高度；窄屏按内容自然展开。 */
export const pageStyleConfig = {
  $viewport: value => {
    if (value) {
      display.set('flex')
      blockSize.set('100dvb')
    }
  },
} satisfies StyleConfig<PageStyleConfig>

rules(`.${componentName}`, {
  'width': '100%',
  'max-width': '80rem',
  'margin-inline': 'auto',
  'padding': 'clamp(1rem, 3vw, 2.5rem)',
  'display': responsiveDisplay,
  'block-size': responsiveBlockSize,
  'flex-direction': 'column',
  'gap': '1.5rem',
  'min-width': '0',
})
