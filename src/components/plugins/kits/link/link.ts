/** 用原生链接包裹宿主，由 Clickable 交付激活与防重入。 */
import { Piv } from '../../../Piv/Piv'
import { createComponent, onCleanup, val, type Source } from '@/foundation'
import { configPlugin } from '../../tools/configPlugin'
import { createInactivePlugin } from '../../tools/createInactivePlugin'
import { clickable, type ClickableController } from '../clickable/clickable'
import './link.style'

export type LinkOptions =
  | { href: Source<string>; openInNewTab?: Source<boolean | undefined>; resolveHref?: never }
  | { href?: never; openInNewTab?: never;
    /**
     * 点击时解析跳转地址。
     * @returns 目标地址，返回 undefined 时不跳转
     */
    resolveHref: () => Promise<string | undefined>
  }

/** 已知地址沿用浏览器导航；需要等待的地址由 resolveHref 提供。 */
export const linkAnchor = createInactivePlugin<LinkOptions, ClickableController>({
  name: 'link',
  // 把节点变成链接。传 resolveHref 时，点击后再取地址
  pluginCore({ pluginOptions: options, addProps }) {
    const resolveHref = options.resolveHref
    let active = true
    if (resolveHref) onCleanup(() => { active = false })

    const clickable_ = configPlugin(clickable, {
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
        get target() { return val(options.openInNewTab) ? '_blank' : undefined },
        get rel() { return val(options.openInNewTab) ? 'noopener noreferrer' : undefined },
      },
      use: clickable_,
    })
    return clickable_.controller
  },
})

/** 插件保留目标组件的标签和引用，把导航交给外层锚点。 */
export const link = createInactivePlugin<LinkOptions, ClickableController>({
  name: 'link',
  // 接入锚点链接的节点声明
  pluginCore({ pluginOptions, addProps }) {
    const linkAnchor_ = configPlugin(linkAnchor, pluginOptions)
    addProps({
      wrapOutside: element => createComponent(Piv<'a'>, { use: linkAnchor_, children: element }),
    })
    return linkAnchor_.controller
  },
})
