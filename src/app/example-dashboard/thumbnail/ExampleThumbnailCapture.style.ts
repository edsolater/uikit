/** 示例缩略图的固定画布与内容裁切。 */
import {
  rules,
  size,
  space,
  contentLayout,
  boundary,
  paint,
  baseSpace,
  baseRadius,
  surfaceColorTheme,
  multiply,
} from '@/style-system'

rules('.example-thumbnail-capture-stage', [
  size({ inlineSize: '800px', blockSize: '450px', minBlockSize: 0 }),
  space({ padding: '32px' }),
  paint({ bg: 'oklch(95.5% 0.018 262)' }),
  {
    'overflow': 'hidden',
    'background-image':
      'radial-gradient(circle at 12% 0%, oklch(74% 0.16 255 / 22%), transparent 46%), radial-gradient(circle at 92% 12%, oklch(78% 0.12 315 / 16%), transparent 42%)',
  },
])
rules('.example-thumbnail-capture-stage > .example-card', [
  size({ minBlockSize: '100%' }),
  contentLayout({ alignContent: 'start' }),
])
rules('.example-thumbnail-capture-stage > section:not(.Content)', [
  size({ minBlockSize: '100%' }),
  space({ padding: '28px' }),
  contentLayout({ display: 'grid', alignContent: 'start', gap: multiply(baseSpace, 1.5) }),
  boundary({ radius: multiply(baseRadius, 3) }),
  paint({ bg: surfaceColorTheme }),
  { overflow: 'hidden' },
])
rules(
  '.example-thumbnail-capture-stage > .example-card > :is(.example-card-head, p), .example-thumbnail-capture-stage > section:not(.Content) > h2',
  { display: 'none' },
)
