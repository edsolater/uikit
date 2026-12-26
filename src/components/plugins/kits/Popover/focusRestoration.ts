/**
 * Popover 关闭或卸载时的焦点恢复模块。
 *
 * 原生关闭后或撤回仍打开的正文时，按焦点去向决定是否恢复。
 *
 * 程序切换入口时，浏览器可能把焦点送回旧按钮。纠正这个落点时还需保留用户已移到别处的焦点。
 */

/**
 * 焦点落空、仍在退场的浮层或已被浏览器送回先前的节点时，尝试聚焦目标并保持滚动位置。
 * 目标缺失、已断开、位于 hidden、inert 或已关闭的浮层内时跳过。目标已有焦点或其他界面已接管时也跳过。
 * @param body - 已关闭或即将撤回的浮层正文
 * @param target - 本次触发按钮，或由上层指定的恢复目标
 * @param nativeReturn - 浏览器可能恢复的旧焦点。省略或传 null 时，只处理焦点落空或仍在退场浮层的情况
 * @example
 * restoreFocus(child, parent) // 子层退出后，必要时把焦点交回父层
 */
export function restoreFocus(body: HTMLElement, target?: HTMLElement, nativeReturn?: Element | null) {
  if (!target?.isConnected || target.closest('[inert], [hidden], [popover]:not(:popover-open)')) return
  const { activeElement, body: page } = body.ownerDocument
  if (activeElement === target) return
  if (activeElement && activeElement !== page && activeElement !== nativeReturn && !body.contains(activeElement) &&
    !activeElement.closest('[popover]:not(:popover-open)')) return
  target.focus({ preventScroll: true })
}
