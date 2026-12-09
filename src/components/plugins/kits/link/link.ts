/** 将同一宿主声明为原生链接，由 Clickable 交付激活与防重入。 */
import { onCleanup, val, type Source } from '@/foundation'
import { createInactivePlugin } from '../../tools/createInactivePlugin'
import { clickable, type ClickableController } from '../clickable/clickable'
import './link.style'

export type LinkOptions =
  | { href: Source<string>; openInNewTab?: Source<boolean | undefined>; resolveHref?: never }
  | { href?: never; openInNewTab?: never; resolveHref: () => Promise<string | undefined> }

/** 已知地址沿用浏览器导航；需要等待的地址由 resolveHref 提供。 */
export const link = createInactivePlugin<LinkOptions, ClickableController>({
  name: 'link',
  pluginCore({ pluginOptions: options, addProps }) {
    const resolveHref = options.resolveHref
    let active = true
    if (resolveHref) onCleanup(() => { active = false })

    const activation = clickable({
      componentName: 'Link',
      preventReentry: true,
      onClick: resolveHref && (event => {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        return resolveHref().then(href => {
          if (active && href) window.location.assign(href)
        })
      }),
    })
    addProps({
      as: 'a',
      class: 'Link',
      htmlProps: {
        href: options.href,
        role: resolveHref ? 'link' : undefined,
        // 高优先级覆盖这两项时无需等待偏好；返回原始 undefined 时让位给下层声明。
        get target() { return val(options.openInNewTab) ? '_blank' : undefined },
        get rel() { return val(options.openInNewTab) ? 'noopener noreferrer' : undefined },
      },
      use: activation,
    })
    return activation.controller
  },
})
