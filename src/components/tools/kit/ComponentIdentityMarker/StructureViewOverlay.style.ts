/**
 * ComponentIdentityMarker 结构查看模式的内部呈现。
 *
 * 分别声明顶层宿主、画布、逐框遮罩和说明文字；不接管原组件布局。
 * 模式内透明元素与裸文字规则也由此统一承接。
 */
import { rules, elevation, size, space, boundary, paint, contentText, createJSSContent, token } from '@/style-system'

rules('.StructureViewOverlay', [
  elevation({ opacity: 1 }),
  size({ width: '100vw', height: '100vh', maxWidth: 'none', maxHeight: 'none' }),
  space({ padding: '0' }),
  boundary({ border: 0 }),
  paint({ bg: 'transparent' }),
  {
    'transform': 'none',
    'transition': 'none',
    'overflow': 'hidden',
    'pointer-events': 'none',
  },
])

rules(['.StructureViewOverlay', '&::backdrop'], { display: 'none' })

rules('.StructureViewOverlay > canvas', size({ width: '100%', height: '100%', maxWidth: 'none', maxHeight: 'none' }))

rules('.StructureViewOverlay > .frame', {
  isolation: 'isolate',
})

export const componentIdentityMarkerStructureViewMaskColor = token(
  'rgb(255 255 255 / 90%)',
  {
    name: 'component-marker-structure-view-mask-color',
  },
)
export const componentIdentityMarkerStructureViewMaskBlur = token('4px', {
  name: 'component-marker-structure-view-mask-blur',
})

/** 每个边界框单独提供遮罩裁剪路径，默认不裁剪，伪元素继承该框的测量结果。 */
const maskClip = token('none', { name: 'structure-view-mask-clip', address: '.StructureViewOverlay > .frame' })

rules('.StructureViewOverlay > .frame::before', [
  paint({ bg: componentIdentityMarkerStructureViewMaskColor }),
  {
    'content': '""',
    'position': 'absolute',
    'inset': 0,
    'z-index': -1,
    'backdrop-filter': createJSSContent(
      resolve => `blur(${resolve(componentIdentityMarkerStructureViewMaskBlur)})`,
      [componentIdentityMarkerStructureViewMaskBlur],
    ),
    // 每个框的逐帧几何数据由其宿主单独传入，不作为全局视觉状态。
    'clip-path': maskClip,
  },
])

rules('.StructureViewOverlay .labels', [size({ maxHeight: '100%' }), { overflow: 'hidden' }])

export const componentIdentityMarkerStructureViewLabelColor = token('#263645', {
  name: 'component-marker-structure-view-label-color',
})

rules('.StructureViewOverlay .label', [
  size({ maxWidth: '100%' }),
  space({ padding: '1px 6px' }),
  paint({ fg: componentIdentityMarkerStructureViewLabelColor }),
  contentText({ fontSize: '11px', lineHeight: '16px', whiteSpace: 'normal', overflowWrap: 'anywhere' }),
  { display: 'block', overflow: 'hidden' },
])

rules('[data-structure-view-hidden]', elevation({ opacity: '0 !important' }))
rules('::highlight(uikit-structure-view-hidden)', paint({ fg: 'transparent' }))
