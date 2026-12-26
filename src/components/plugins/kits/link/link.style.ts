/**
 * 链接的可辨识状态。
 *
 * 为悬停和键盘焦点提供反馈。
 *
 * 导航反馈无需额外卡片皮肤。
 */
import { rules, paint, contentText, clickable, isFocusVisible, atom, brandColorTheme, oklch, add } from '@/style-system'

rules('.Link', [
  paint({
    fg: atom(brandColorTheme, {
      hover: oklch(brandColorTheme, {
        lightness: current => add(current, -0.04),
        chroma: current => add(current, 0.01),
      }),
    }),
  }),
  contentText({
    textDecoration: atom('none', { hover: 'underline', [isFocusVisible]: 'underline' }),
    textUnderlineOffset: '.2em',
  }),
  clickable({ cursor: 'pointer' }),
])

// 链接为每个直属元素提供导航反馈，更深层的内容沿用自己的样式。
rules('a.Link > *', [paint({ fg: 'inherit' }), { cursor: 'inherit' }])
