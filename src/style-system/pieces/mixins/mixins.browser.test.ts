/**
 * 基础 Mixin 和具体效果的浏览器样式测试。
 *
 * 检查材质、流内外距与状态切换后的计算样式。
 *
 * 确保定位或外部规则接管外距时，材质仍能独立生效。
 */
import { onTestFinished, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { atom } from '../../atom'
import { compileCSS } from '../../css-root'
import { rules } from '../../rule'
import { cssTokenName, createTokenStyleReader, conditionToken } from '../../token'
import { contextEmphasis, contextDisabled } from '../tokens/context'
import { multiply } from '../functions/calc'
import { stateCondition } from '../../state-condition'
import type { JSSValuable } from '../../content'
import { baseMargin, baseSpace } from '../tokens/space'
import { clickable } from './effects/clickable'
import { shrinkableText } from './effects/shrinkableText'
import { size } from './base/size'
import { contentLayout } from './base/contentLayout'
import { contentText } from './base/contentText'
import { elevation } from './base/elevation'
import { space } from './base/space'
import { material } from './base/material'
import { frostedAcrylicTokens } from './surface-material/frostedAcrylic'
import { boundary } from './base/boundary'
import { paint } from './base/paint'

const plain = conditionToken(stateCondition('&[data-appearance="plain"]'), 'mixinPlain')
const levelTwo = conditionToken(stateCondition('&[data-level="2"]'), 'mixinLevelTwo')

// 只检查参数类型，无需在页面登记这些样式。
if (false) {
  // @ts-expect-error 外距使用 margin。
  space({ separation: 'distinct' })
  // @ts-expect-error 密度和精确内距不能同时接管内距。
  space({ density: 'compact', padding: '4px' })
  // @ts-expect-error 模糊半径需要长度单位。
  material({ name: 'frostedAcrylic', blur: 24 })
  // @ts-expect-error 阴影不接受裸数字。
  elevation(2)
  space({ margin: atom(0.5, { strong: 1 }) })
  space({ margin: atom(0.5, { emphasis: { strong: 1 } }) })
  space({ margin: atom('-8px', { hover: '.5rem', [plain]: 'auto 8px' }) })
  space({ margin: atom('inherit', { hover: '2rem', [plain]: 'revert-rule' }) })
}

test('内外距倍率各用自己的基础尺度，脱流时仍保留内距', () => {
  const combined = rules('.ScaledSpace', space({ margin: 3, padding: 2 }))
  const dynamic = rules('.DynamicSpace', space({
    margin: () => 0.5,
    padding: atom(multiply(baseSpace, 2), { [plain]: 0, strong: '5px' }),
  }))
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    style.textContent = compileCSS()
    item.style.setProperty(cssTokenName(baseMargin), '10px')
    item.style.setProperty(cssTokenName(baseSpace), '6px')
    item.className = 'ScaledSpace'
    const css = getComputedStyle(item)
    expect(css.marginBlock).toBe('30px')
    expect(css.marginInline).toBe('0px')
    expect(css.padding).toBe('12px')
    item.dataset.plugin = 'fixed'
    expect(css.marginBlock).toBe('0px')
    expect(css.padding).toBe('12px')
    delete item.dataset.plugin
    item.className = 'DynamicSpace'
    expect(css.marginBlock).toBe('5px')
    expect(css.padding).toBe('12px')
    item.dataset.appearance = 'plain'
    expect(css.padding).toBe('0px')
    delete item.dataset.appearance
    item.style.setProperty(cssTokenName(contextEmphasis), 'strong')
    expect(css.padding).toBe('5px')
  } finally {
    combined.remove()
    dynamic.remove()
    item.remove()
    style.remove()
  }
})

test('磨砂装饰层继承宿主的实例参数，显式零值生效，撤销后恢复默认值', () => {
  const surface = rules('.FrostedLayers', material('frostedAcrylic'))
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  item.className = 'FrostedLayers'
  const layers = () => [
    getComputedStyle(item, '::before').opacity,
    getComputedStyle(item, '::after').padding,
    getComputedStyle(item, '::after').opacity,
  ]
  try {
    style.textContent = compileCSS()
    const defaults = layers()
    expect(defaults).toEqual(['0.08', '1px', '0.6'])
    const { grain, edgeWidth, edgeOpacity } = frostedAcrylicTokens
    const overrides = createTokenStyleReader(() => {
      grain.set(0)
      edgeWidth.set('3px')
      edgeOpacity.set(0.2)
    }, onTestFinished)()
    for (const [key, value] of Object.entries(overrides)) item.style.setProperty(key, String(value))
    expect(layers()).toEqual(['0', '3px', '0.2'])
    for (const key of Object.keys(overrides)) item.style.removeProperty(key)
    expect(layers()).toEqual(defaults)
  } finally {
    surface.remove()
    item.remove()
    style.remove()
  }
})

test('外距和磨砂材质可单选或组合，脱流仅让出外距', () => {
  const spacing = rules('.BoxSpacing', space({ margin: 1 }))
  const surface = rules('.BoxSurface', material('frostedAcrylic'))
  const combined = rules('.BoxCombined', [
    space({ margin: 3 }),
    material({ name: 'frostedAcrylic', blur: atom('16px', { strong: '24px' }) }),
    boundary({ radius: '6px' }),
    paint({ bg: 'red' }),
  ])
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    style.textContent = `:where(.BoxSurface, .BoxCombined) { margin-block: 7px; } ${compileCSS()}`
    item.style.setProperty(cssTokenName(baseMargin), '20px')
    const css = getComputedStyle(item)
    item.className = 'BoxSpacing'
    expect(css.marginBlock).toBe('20px')
    expect(css.backdropFilter).toBe('none')
    expect(getComputedStyle(item, '::before').content).toBe('none')

    item.className = 'BoxSurface'
    expect(css.marginBlock).toBe('7px')
    expect(css.backdropFilter).toContain('blur(48px)')
    expect(getComputedStyle(item, '::before').backgroundImage).toContain('data:image/svg+xml')
    expect(getComputedStyle(item, '::after').borderRadius).toBe(css.borderRadius)

    item.className = 'BoxCombined'
    expect(css.marginBlock).toBe('60px')
    expect(css.borderRadius).toBe('6px')
    expect(getComputedStyle(item, '::after').borderRadius).toBe('6px')
    expect(css.backgroundColor).toBe('rgb(255, 0, 0)')
    expect(css.backgroundImage).toContain('linear-gradient')
    expect(css.backdropFilter).toContain('blur(16px)')
    item.dataset.plugin = 'fixed'
    item.style.setProperty(cssTokenName(contextEmphasis), 'strong')
    expect(css.marginBlock).toBe('7px')
    expect(css.backdropFilter).toContain('blur(24px)')
    expect(getComputedStyle(item, '::after').pointerEvents).toBe('none')
  } finally {
    spacing.remove()
    surface.remove()
    combined.remove()
    item.remove()
    style.remove()
  }
})

test('省略状态和脱流条件同时约束默认边距与状态边距', () => {
  const handle = rules('.MarginSample', [
    space({ margin: atom(multiply(baseMargin, 0.5), { strong: multiply(baseMargin, 2), [levelTwo]: '3px 5px', [plain]: 'revert-rule' }) }),
  ])
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    style.textContent = `:where(.MarginSample) { margin-block: 7px; } ${compileCSS()}`
    item.className = 'MarginSample'
    item.style.setProperty(cssTokenName(baseMargin), '20px')
    const css = getComputedStyle(item)
    expect(css.marginBlock).toBe('10px')
    item.style.setProperty(cssTokenName(contextEmphasis), 'strong')
    expect(css.marginBlock).toBe('40px')
    item.dataset.level = '2'
    expect(css.marginBlock).toBe('3px 5px')
    item.dataset.appearance = 'plain'
    expect(css.marginBlock).toBe('7px')
    delete item.dataset.appearance
    item.dataset.plugin = 'fixed'
    expect(css.marginBlock).toBe('7px')
    delete item.dataset.plugin
    expect(css.marginBlock).toBe('3px 5px')
  } finally {
    handle.remove()
    item.remove()
    style.remove()
  }
})

test.each([
  ['倍率回调', (base: JSSValuable) => multiply(base, 2), '20px'],
  ['具体长度', '2rem', '32px'],
] as const)('%s 在悬停和轻量外观交集让位后恢复，默认倍率每轮只读一次', async (_, hover, expected) => {
  let reads = 0
  const handle = rules('.MarginSample', [
    space({
      margin: atom(multiply(baseMargin, () => {
        reads++
        return 0.5
      }), { hover, [plain]: 'revert-rule' }),
    }),
  ])
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    expect(reads).toBe(0)
    item.className = 'MarginSample'
    item.style.height = '24px'
    item.style.setProperty(cssTokenName(baseMargin), '20px')
    const css = getComputedStyle(item)
    for (const round of [1, 2]) {
      style.textContent = `:where(.MarginSample) { margin-block: 7px; } ${compileCSS()}`
      expect(reads).toBe(round)
      expect(css.marginBlock).toBe('10px')
      await userEvent.hover(item)
      expect(css.marginBlock).toBe(expected)
      item.dataset.appearance = 'plain'
      expect(css.marginBlock).toBe('7px')
      delete item.dataset.appearance
      expect(css.marginBlock).toBe(expected)
      await userEvent.unhover(item)
    }
  } finally {
    handle.remove()
    item.remove()
    style.remove()
  }
})

test('密度跟随字号和基础尺度，脱流时保留，换行后容器增高', () => {
  const compact = rules('.CompactNote', space({ density: 'compact' }))
  const roomy = rules('.RoomyNote', space({ density: 'comfortable' }))
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    style.textContent = compileCSS()
    item.className = 'CompactNote'
    item.dataset.plugin = 'fixed'
    item.style.cssText = 'width: 100px; font-size: 16px; line-height: 1.5'
    item.style.setProperty(cssTokenName(baseSpace), '8px')
    item.textContent = '说明'
    const css = getComputedStyle(item)
    expect(css.paddingBlock).toBe('4px')
    expect(css.paddingInline).toBe('8px')
    const height = item.offsetHeight
    item.textContent = '这是会换行的长说明，需要保留每行文字'
    expect(item.offsetHeight).toBeGreaterThan(height)
    item.style.fontSize = '24px'
    expect(css.paddingBlock).toBe('5px')
    item.style.setProperty(cssTokenName(baseSpace), '16px')
    expect(css.paddingBlock).toBe('7px')
    item.className = 'RoomyNote'
    expect(css.paddingBlock).toBe('14px')
    expect(css.paddingInline).toBe('28px')
  } finally {
    compact.remove()
    roomy.remove()
    item.remove()
    style.remove()
  }
})

test('背景色的透明度只影响底色，整体不透明度可独立于阴影调整', () => {
  const handle = rules('.LayerSample', [
    paint({ fg: 'black', bg: 'rgb(255 0 0 / 50%)' }),
    elevation('raised'),
    elevation({ opacity: atom(0.6, { [plain]: 0 }) }),
  ])
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    item.className = 'LayerSample'
    style.textContent = compileCSS()
    const css = getComputedStyle(item)
    expect(css.color).toBe('rgb(0, 0, 0)')
    expect(css.backgroundColor).toBe('rgba(255, 0, 0, 0.5)')
    expect(css.opacity).toBe('0.6')
    expect(css.boxShadow).not.toBe('none')
    item.dataset.appearance = 'plain'
    expect(css.opacity).toBe('0')
    expect(css.backgroundColor).toBe('rgba(255, 0, 0, 0.5)')
  } finally {
    handle.remove()
    item.remove()
    style.remove()
  }
})

test('竖排时保留宽度收缩，行首边界与留白随文字方向改变', () => {
  const handle = rules('.LogicalBox', [
    size({ minBlockSize: '24px', minWidth: 0 }),
    space({ marginInline: '6px', marginBlockEnd: '4px', padding: { inlineStart: 2 } }),
    boundary({ borderInlineStart: ['3px', 'solid', 'currentColor'] }),
  ])
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    style.textContent = `:where(.LogicalBox) { border-right: 1px dashed; padding-right: 3px } ${compileCSS()}`
    item.className = 'LogicalBox'
    item.style.setProperty(cssTokenName(baseSpace), '5px')
    const css = getComputedStyle(item)
    expect(css.minHeight).toBe('24px')
    expect(css.borderLeftWidth).toBe('3px')
    expect(css.paddingLeft).toBe('10px')
    item.style.writingMode = 'vertical-rl'
    expect(css.minWidth).toBe('0px')
    expect(css.borderTopWidth).toBe('3px')
    expect(css.borderRightStyle).toBe('dashed')
    expect(css.paddingTop).toBe('10px')
    expect(css.paddingRight).toBe('3px')
    expect(css.marginLeft).toBe('4px')
    item.dataset.plugin = 'fixed'
    expect(css.marginLeft).toBe('0px')
    expect(css.marginTop).toBe('6px')
  } finally {
    handle.remove()
    item.remove()
    style.remove()
  }
})

test('显式指定点击宿主时，子元素随宿主的键盘焦点、按压和禁用状态变化', async () => {
  const handle = rules('.ActionLabel', clickable({ address: '.ActionHost', press: true, focusColor: 'blue' }))
  const style = document.head.appendChild(document.createElement('style'))
  const host = document.body.appendChild(document.createElement('button'))
  const label = host.appendChild(document.createElement('div'))
  try {
    host.className = 'ActionHost'
    label.className = 'ActionLabel'
    style.textContent = compileCSS()
    const css = getComputedStyle(label)
    expect(css.cursor).toBe('pointer')
    expect(css.outlineStyle).toBe('none')
    await userEvent.tab()
    expect(css.outlineColor).toBe('rgb(0, 0, 255)')
    expect(css.outlineOffset).toBe('2px')
    await userEvent.keyboard('[Space>]')
    try {
      expect(css.transform).toBe('matrix(1, 0, 0, 1, 0, 1)')
      host.style.setProperty(cssTokenName(contextDisabled), '1')
      expect(css.cursor).toBe('not-allowed')
      expect(css.transform).toBe('none')
    } finally {
      await userEvent.keyboard('[/Space]')
    }
  } finally {
    handle.remove()
    host.remove()
    style.remove()
  }
})

test('默认点击效果只切换光标，保留宿主的层次、变换、文字选择、轮廓与动效', () => {
  const handle = rules('.SelectableTitle', [
    elevation({ opacity: 0.8 }),
    boundary({ outline: { value: '1px solid blue', offset: '3px' } }),
    shrinkableText,
    { transform: 'scale(2)', 'user-select': 'text', transition: 'color 2s' },
    clickable(),
  ])
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('div'))
  try {
    item.className = 'SelectableTitle'
    style.textContent = compileCSS()
    const css = getComputedStyle(item)
    expect(css.cursor).toBe('pointer')
    expect(css.opacity).toBe('0.8')
    expect(css.userSelect).toBe('text')
    expect(css.transitionProperty).toBe('color')
    expect(css.outlineStyle).toBe('solid')
    expect(css.outlineOffset).toBe('3px')
    expect(css.transform).toBe('matrix(2, 0, 0, 2, 0, 0)')
    expect(css.textOverflow).toBe('ellipsis')
    item.style.setProperty(cssTokenName(contextDisabled), '1')
    item.style.setProperty(cssTokenName(contextEmphasis), 'soft')
    expect(css.cursor).toBe('not-allowed')
    expect(css.opacity).toBe('0.8')
  } finally {
    handle.remove()
    item.remove()
    style.remove()
  }
})

test('点击反馈可以单独设置文字选择和不透明度，保留阴影并接受零值', () => {
  const handle = rules('.ActionFeedback', [
    elevation('0 1px 2px black'),
    clickable({ opacity: atom(1, { disabled: 0.4 }), userSelect: 'none' }),
  ])
  const hidden = rules('.TransparentAction', clickable({ opacity: 0 }))
  const style = document.head.appendChild(document.createElement('style'))
  const item = document.body.appendChild(document.createElement('button'))
  try {
    item.className = 'ActionFeedback'
    style.textContent = compileCSS()
    const css = getComputedStyle(item)
    expect(css.userSelect).toBe('none')
    expect(css.opacity).toBe('1')
    item.disabled = true
    expect(css.cursor).toBe('not-allowed')
    expect(css.opacity).toBe('0.4')
    expect(css.boxShadow).not.toBe('none')
    item.className = 'TransparentAction'
    expect(css.opacity).toBe('0')
  } finally {
    hidden.remove()
    handle.remove()
    item.remove()
    style.remove()
  }
})

test('尺寸、排列、文字与主题阴影可共同生效，滤镜单项让位不移除装饰的包含块', () => {
  const parent = rules('.FrostedHost', material({ name: 'frostedAcrylic', blur: '36px' }))
  const handle = rules('.FrostedNote', [
    material({ name: 'frostedAcrylic', blur: atom('12px', { [plain]: '0px' }) }),
    size({ width: '120px', maxWidth: '100px', minHeight: '30px', aspectRatio: '2 / 1' }),
    contentLayout({ mode: 'column', alignItems: 'center', gap: '6px' }),
    contentText({ fontWeight: 600, lineHeight: 1.5, fontSize: '16px' }),
    elevation('raised'),
  ])
  const style = document.head.appendChild(document.createElement('style'))
  const host = document.body.appendChild(document.createElement('div'))
  const item = host.appendChild(document.createElement('div'))
  try {
    host.className = 'FrostedHost'
    item.className = 'FrostedNote'
    style.textContent = compileCSS()
    const css = getComputedStyle(item)
    expect(css.width).toBe('100px')
    expect(css.height).toBe('50px')
    expect(css.flexDirection).toBe('column')
    expect(css.alignItems).toBe('center')
    expect(css.gap).toBe('6px')
    expect(css.fontWeight).toBe('600')
    expect(css.lineHeight).toBe('24px')
    expect(css.boxShadow).not.toBe('none')
    expect(css.backdropFilter).toContain('blur(12px)')
    item.dataset.appearance = 'plain'
    expect(css.backdropFilter).toContain('blur(0px)')
    expect(css.backdropFilter).toContain('saturate(')
    expect(getComputedStyle(host).backdropFilter).toContain('blur(36px)')
  } finally {
    handle.remove()
    parent.remove()
    host.remove()
    style.remove()
  }
})
