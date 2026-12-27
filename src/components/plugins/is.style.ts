/** 既有 is 功能类的样式，由 Style System 统一登记。 */
import { rules, size, boundary, paint, stateCondition } from '@/style-system'

rules(['@layer is', '.is:backdrop-root'], {
  'clip-path': 'inset(0)',
})

const isOverlaySupported = stateCondition('@supports (overflow: overlay)')

rules(['@layer is', '.is:scroll-area'], {
  'overflow': 'auto',
  'scrollbar-gutter': 'stable',
  'overscroll-behavior': 'contain',
})
rules(['@layer is', '.is:scroll-area', isOverlaySupported], { overflow: 'overlay' })
rules(['@layer is', '.is:scroll-area', '&::-webkit-scrollbar'], size({ width: '10px', height: '10px' }))
rules(['@layer is', '.is:scroll-area', '&::-webkit-scrollbar-track'], paint({ bg: 'transparent' }))
rules(
  ['@layer is', '.is:scroll-area', '&::-webkit-scrollbar-thumb'],
  [
    boundary({ border: '3px solid transparent', radius: '999px' }),
    paint({ bg: 'rgb(255 255 255 / 0.22)' }),
    { 'background-clip': 'content-box' },
  ],
)
rules(['@layer is', '.is:scroll-area', '&::-webkit-scrollbar-thumb:hover'], paint({ bg: 'rgb(255 255 255 / 0.34)' }))
rules(['@layer is', '.is:scroll-area', '&::-webkit-scrollbar-corner'], paint({ bg: 'transparent' }))
rules(['@layer is', '.is:self-host-scroll-behavior'], {
  'overflow-anchor': 'none',
})
