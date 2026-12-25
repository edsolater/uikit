/**
 * 这里定义分区的网格布局和可替换的默认交互反馈。
 *
 * 按分区比例分配空间，分别设置分隔线的视觉粗细和鼠标热区，并用光标和落点提示说明当前操作。
 *
 * 默认外观应让正文保持醒目，关闭视觉反馈后仍能拖动和调整尺寸。
 */
import { atom, rules, stateCondition, token } from '@/style-system'

const fill = {
  'min-inline-size': 0,
  'min-block-size': 0,
  'block-size': '100%',
}

rules('.flow-layout', fill)
rules('.flow-group', { ...fill, position: 'relative' })

// 两个分区按比例分配剩余空间，中间一轨由分隔区域决定。
const tracks = 'minmax(0, var(--flow-first)) auto minmax(0, var(--flow-second))'
const single = 'minmax(0, 1fr)'

rules('.flow-split', {
  ...fill,
  'display': 'grid',
  '--flow-first': '1fr',
  '--flow-second': '1fr',
  'grid-template': atom(`${single} / ${tracks}`, {
    '&[data-axis="y"]': `${tracks} / ${single}`,
  }),
})

// 鼠标热区独立于内部线条。自定义渲染返回空值时不保留热区。
const divider = '.flow-divider:is([role="separator"], :not(:empty))'
const isHorizontal = stateCondition('.flow-split[data-axis="y"] > &')
const drag = { 'touch-action': 'none', 'user-select': 'none' }

rules(divider, {
  ...drag,
  'display': 'grid',
  'min-inline-size': '8px',
  'min-block-size': '8px',
  'place-items': atom('stretch center', { [isHorizontal]: 'center stretch' }),
  'cursor': atom('col-resize', { [isHorizontal]: 'row-resize' }),
})

// 线条沿分隔区域的长边拉伸，短边只画一个像素。
const line = '.flow-divider[data-flow-feedback]'

rules([line, '&::before'], {
  'content': '""',
  'min-inline-size': '1px',
  'min-block-size': '1px',
  'background': 'currentColor',
  'opacity': token(0.12, {
    name: 'flow-divider-opacity',
    address: line,
    state: { hover: 0.65 },
  }),
})

// 插入提示只在重排时接管手柄边缘，平时保留宿主自己的阴影。
rules('[data-plugin~="flow-handle"]', {
  'user-select': 'none',
  'cursor': atom('omit', {
    '&[data-flow-feedback]': 'grab',
    '&[data-flow-feedback][data-flow-dragging="true"]': 'grabbing',
  }),
  'box-shadow': atom('omit', {
    '&[data-flow-feedback][data-flow-drop="before"]': 'inset 2px 0 currentColor',
    '&[data-flow-feedback][data-flow-drop="after"]': 'inset -2px 0 currentColor',
  }),
})

// 合并预览覆盖整组，拆分预览只覆盖目标半区。
const preview = '.flow-group[data-flow-feedback][data-flow-drop]'

rules([preview, '&::after'], {
  'content': '""',
  'position': 'absolute',
  'pointer-events': 'none',
  'outline': '2px dashed currentColor',
  'outline-offset': '-2px',
  'inset': token('0', {
    name: 'flow-preview-inset',
    address: preview,
    state: {
      '&[data-flow-drop="left"]': '0 50% 0 0',
      '&[data-flow-drop="right"]': '0 0 0 50%',
      '&[data-flow-drop="top"]': '0 0 50%',
      '&[data-flow-drop="bottom"]': '50% 0 0',
    },
  }),
})
