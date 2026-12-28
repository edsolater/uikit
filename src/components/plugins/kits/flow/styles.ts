/**
 * 这里定义分区的网格布局和可替换的默认交互反馈。
 *
 * 按分区比例分配空间，分别设置分隔线的视觉粗细和鼠标热区，并用光标和落点提示说明当前操作。
 *
 * 默认外观应让正文保持醒目，关闭视觉反馈后仍能拖动和调整尺寸。
 */
import { rules, elevation, size, contentLayout, boundary, paint, atom, joinTokens, token } from '@/style-system'

/** 分区填满可用高度，两个方向都允许收缩。 */
const fill = size({ minInlineSize: 0, minBlockSize: 0, blockSize: '100%' })

rules('.flow-layout', fill)
rules('.flow-group', [fill, { position: 'relative' }])

/** 分割节点的排列轴，默认 x，y 表示上下分区。分隔热区继承所在分割的轴。 */
const axis = token('x', { name: 'flow-axis', address: '.flow-split', cases: { 'flow-vertical': 'y' } })

/** 第一分区的轨道比例，拖动时由分隔手势直接改写。 */
export const firstTrack = token('1fr', { name: 'flow-first', address: '.flow-split' })

/** 第二分区的轨道比例，初始与第一分区等宽或等高。 */
export const secondTrack = token('1fr', { name: 'flow-second', address: '.flow-split' })

/** 两个分区按比例分配剩余空间，中间一轨由分隔区域决定。 */
const tracks = joinTokens(['minmax(0, ', firstTrack, ') auto minmax(0, ', secondTrack, ')'], { separator: '' })
const single = 'minmax(0, 1fr)'

rules('.flow-split', [
  fill,
  contentLayout({
    display: 'grid',
    gridTemplate: atom(joinTokens([single, '/', tracks], 'in-sequence'), {
      'flow-vertical': joinTokens([tracks, '/', single], 'in-sequence'),
    }),
  }),
])

// 鼠标热区独立于内部线条。自定义渲染返回空值时不保留热区。
const divider = '.flow-divider:is([role="separator"], :not(:empty))'

rules(divider, [
  size({ minInlineSize: '8px', minBlockSize: '8px' }),
  contentLayout({ display: 'grid', placeItems: atom('stretch center', { 'flow-vertical': 'center stretch' }) }),
  {
    'touch-action': 'none',
    'user-select': 'none',
    'cursor': atom('col-resize', { 'flow-vertical': 'row-resize' }),
  },
])

/** 是否提供默认反馈。分组、热区和手柄独立选择，关闭或自定义线条时为 0。 */
const feedback = token(0, { name: 'flow-feedback', address: ':is(.flow-group, .flow-divider, [data-plugin~="flow-handle"])' })

/** 默认细线沿分隔区域的长边拉伸，短边只画一个像素。 */
const line = '.flow-divider'

/** 鼠标悬停在整条热区时，伪元素绘制的细线一起变亮。 */
const dividerOpacity = token(0.12, {
  name: 'flow-divider-opacity',
  address: line,
  state: { hover: 0.65 },
})

rules(
  [line, '&::before'],
  [
    elevation({ opacity: dividerOpacity }),
    size({ minInlineSize: '1px', minBlockSize: '1px' }),
    paint({ bg: 'currentColor' }),
    { content: feedback('""', 'none') },
  ],
)

/** 拖动手柄的实际宿主。 */
const handle = '[data-plugin~="flow-handle"]'

/** 当前手柄是否正在拖动，默认 0，激活时为 1。 */
const dragging = token(0, { name: 'flow-dragging', address: handle })

/** 落点的方向。手柄使用 before 或 after，分组使用四边或 center，退出后恢复 none。 */
export const drop = token('none', { name: 'flow-drop', address: ':is(.flow-group, [data-plugin~="flow-handle"])' })

rules(handle, [
  // 只在重排预览存在时接管手柄边缘，平时保留宿主自己的阴影。
  elevation({
    shadow: feedback(drop({
      before: 'inset 2px 0 currentColor',
      after: 'inset -2px 0 currentColor',
    }, 'revert-rule'), 'revert-rule'),
  }),
  { 'user-select': 'none', 'cursor': feedback(dragging('grabbing', 'grab'), 'revert-rule') },
])

// 合并预览覆盖整组，拆分预览只覆盖目标半区。
const preview = '.flow-group'

/** 伪元素从所在分组读取当前拖放方向对应的覆盖范围。 */
const previewInset = token('0', {
  name: 'flow-preview-inset',
  address: preview,
  state: {
    'flow-drop': {
      left: '0 50% 0 0',
      right: '0 0 0 50%',
      top: '0 0 50%',
      bottom: '50% 0 0',
    },
  },
})

rules([preview, '&::after'], [
  boundary({ outline: { value: '2px dashed currentColor', offset: '-2px' } }),
  {
    'content': feedback(drop({ none: 'none' }, '""'), 'none'),
    'position': 'absolute',
    'pointer-events': 'none',
    'inset': previewInset,
  },
])
