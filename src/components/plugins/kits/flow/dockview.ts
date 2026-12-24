import { createDockview, themeLight } from 'dockview'

/**
 * 阻止删除键关闭标签，编辑区仍可正常删除文字。
 * @param event - 布局根捕获的按键事件
 */
function preventTabClose(event: KeyboardEvent) {
  if (event.key !== 'Delete' && event.key !== 'Backspace') return
  if (!(event.target instanceof Element && event.target.matches('.dv-tab'))) return
  event.preventDefault()
  event.stopPropagation()
}

/**
 * 在容器内建立独立的排版区域。
 * @param area - 承载布局的容器节点
 * @returns 登记内容和释放区域的入口
 * @example
 * const layout = createLayout(area)
 * layout.add(record, '记录') // 区域内出现记录标签
 */
export function createLayout(area: HTMLElement) {
  const root = area.appendChild(document.createElement('div'))
  root.className = 'flow-layout'
  root.addEventListener('keydown', preventTabClose, true)
  let nextId = 0
  const api = createDockview(root, {
    theme: themeLight,
    disableFloatingGroups: true,
    closeEmptyGroups: true,
    defaultRenderer: 'always',
    messages: {
      panelOpened: title => `已打开${title}`,
      panelClosed: title => `已移除${title}`,
      groupMaximized: title => `已最大化${title}所在分组`,
      groupRestored: title => `已还原${title}所在分组`,
    },
    defaultTabComponent: 'flow',
    // 只显示标题，标签的存续由业务宿主决定。
    createTabComponent() {
      const element = document.createElement('div')
      element.className = 'dv-default-tab'
      return {
        element,
        init({ title }) {
          element.textContent = title
        },
      }
    },
    // 让 Dockview 管理内容容器，Solid 继续管理其中的原宿主。
    createComponent() {
      const element = document.createElement('div')
      element.className = 'flow-content'
      const anchor = document.createComment('flow')
      return {
        element,
        // 保留原位置，释放面板时将宿主交还给原渲染链。
        init({ params }) {
          const host: HTMLElement = params.host
          host.before(anchor)
          element.appendChild(host)
        },
        dispose() {
          anchor.replaceWith(element.firstChild!)
        },
      }
    },
  })

  return {
    /**
     * 将已有宿主登记为一个标签。
     * @param host - 容器中的内容节点
     * @param title - 标签显示文字
     * @returns 撤销本次登记的清理函数
     * @example
     * const remove = layout.add(record, '记录')
     * remove() // 记录标签消失，原节点回到登记前的位置
     */
    add(host: HTMLElement, title: string) {
      const panel = api.addPanel({
        id: String(++nextId),
        component: 'flow',
        title,
        params: { host },
      })
      return () => {
        if (api.getPanel(panel.id)) api.removePanel(panel)
      }
    },
    /** 释放按键监听与布局实例，移除布局根。 */
    dispose() {
      root.removeEventListener('keydown', preventTabClose, true)
      api.dispose()
      root.remove()
    },
  }
}
