/** 控制 UIKit 根中的鼠标选字：Alt 配合左键，或直接用右键拖选。 */

const primaryMouseButtonMask = 1
const secondaryMouseButtonMask = 2
const rightDragThreshold = 4
const altTapWindowMs = 1000
const editingInputTypes = ['text', 'search', 'url', 'tel', 'email', 'password', 'number']

type MousePoint = Pick<MouseEvent, 'clientX' | 'clientY'>

type MouseSelection = {
  root: HTMLElement
  mode: 'blocked' | 'native' | 'manual'
  startCaret?: CaretPosition
  lastMove?: MousePoint
  editor?: HTMLInputElement | HTMLTextAreaElement
  x: number
  y: number
  moved: boolean
}

type RightPress = {
  root: HTMLElement
  dragStart?: { caret: CaretPosition; x: number; y: number }
  usedForSelection: boolean
}

const documentSelections = new WeakMap<Document, ReturnType<typeof createDocumentSelection>>()

/**
 * 让同一文档里的选区容器共用监听。移除最后一个容器时停止监听。
 * @param root - 允许处理文本选区的容器
 * @returns 移除这个根的函数，文档没有窗口时为 undefined
 * @example
 * const release = installTextSelectionCapability(article) // 返回解除选区监听的入口
 */
export function installTextSelectionCapability(root: HTMLElement) {
  const document = root.ownerDocument
  const window = document.defaultView
  if (!window) return

  let selection = documentSelections.get(document)
  if (!selection) {
    selection = createDocumentSelection(document, window)
    documentSelections.set(document, selection)
  }
  return selection.addRoot(root)
}

/**
 * 监听文档中的鼠标和键盘操作，协调多个根的文本选择。
 * @param document - 根节点所属文档
 * @param window - 对应的浏览器窗口
 * @returns 可添加选区根节点的对象
 * @example
 * createDocumentSelection(document, window).addRoot(root) // 接入一个选区容器
 */
function createDocumentSelection(document: Document, window: Window & typeof globalThis) {
  const roots = new Set<HTMLElement>()
  const listeners = new AbortController()
  const options = { capture: true, signal: listeners.signal }
  let mouseSelection: MouseSelection | undefined
  let altTapPending = false
  let altTapDeadline = 0
  let rightPress: RightPress | undefined

  /**
   * 记录按下的位置和按键，决定能否拖选文字。
   * @param event - 鼠标按下事件
   * @example
   * mouseDown(event) // 在根内单独按右键且找到插入点时，记住拖选起点
   */
  function mouseDown(event: MouseEvent) {
    if (event.button !== 0 && event.button !== 2) return
    if (event.altKey) altTapPending = false
    const path = event.composedPath()
    const root = path.find((target): target is HTMLElement => target instanceof window.HTMLElement && roots.has(target))
    if (event.button === 2) {
      startRightPress(root, event)
      return
    }

    // 根外按下左键也会用掉这次 Alt 授权，并结束之前的右拖。
    const altTapAllowsSelection = window.performance.now() < altTapDeadline
    altTapDeadline = 0
    mouseSelection = undefined
    const startedWithRightButton = (event.buttons & secondaryMouseButtonMask) !== 0
    if (rightPress && startedWithRightButton) finishRightDrag(rightPress, root)
    if (!root) return

    let mode: MouseSelection['mode'] = 'blocked'
    if (event.altKey || startedWithRightButton) mode = 'native'
    else if (altTapAllowsSelection) {
      const link = path.some(target => target instanceof window.HTMLAnchorElement && target.hasAttribute('href'))
      mode = link ? 'manual' : 'native'
    }
    mouseSelection = startLeftDrag(root, event, path[0], mode)
    if (mouseSelection.editor && event.detail > 1) event.preventDefault()
  }

  /**
   * 记录右键按下的位置。根外按下或左键已按住时只清除上一轮手势。
   * @param root - 指针所在的选区容器
   * @param event - 右键按下事件
   * @example
   * startRightPress(undefined, event) // 清除旧手势
   */
  function startRightPress(root: HTMLElement | undefined, event: MouseEvent) {
    rightPress = undefined
    if (!root || (event.buttons & primaryMouseButtonMask)) return
    const caret = caretInRoot(root, event)
    rightPress = {
      root,
      dragStart: caret ? { caret, x: event.clientX, y: event.clientY } : undefined,
      usedForSelection: false,
    }
  }

  /**
   * 右键仍按住时切换到左拖。同根时收起右拖产生的选区，防止浏览器拖放已选文字。
   * @param press - 正在结束的右键手势
   * @param root - 左键按下时的选区容器，根外为 undefined
   * @example
   * finishRightDrag(press, undefined) // 清除起点，保留原容器的选区
   */
  function finishRightDrag(press: RightPress, root: HTMLElement | undefined) {
    const anchor = press.dragStart?.caret.offsetNode
    if (press.root === root && press.usedForSelection && anchor) {
      if (isEditor(anchor)) {
        const end = anchor.selectionEnd
        if (end !== null) anchor.setSelectionRange(end, end)
      } else {
        document.getSelection()?.removeAllRanges()
      }
    }
    press.dragStart = undefined
    if (press.root === root) press.usedForSelection = true
  }

  function isEditor(target: EventTarget) {
    return target instanceof window.HTMLInputElement || target instanceof window.HTMLTextAreaElement
  }

  /**
   * 为左拖记录选区起点，原生选字交给浏览器，其他模式保留中途切换所需的插入点。
   * @param root - 选区容器
   * @param event - 提供鼠标起始坐标
   * @param target - 事件路径中的原始目标
   * @param mode - 当前手势采用的选字方式
   * @returns 后续移动和松开事件共用的手势记录
   * @example
   * startLeftDrag(root, event, target, 'native').startCaret // undefined
   */
  function startLeftDrag(root: HTMLElement, event: MouseEvent, target: EventTarget, mode: MouseSelection['mode']): MouseSelection {
    const editor = mode !== 'native' && isEditor(target) &&
      (target instanceof window.HTMLTextAreaElement || editingInputTypes.includes(target.type))
      ? target
      : undefined
    return {
      root,
      mode,
      startCaret: mode === 'native' ? undefined : caretInRoot(root, event),
      editor,
      x: event.clientX,
      y: event.clientY,
      moved: false,
    }
  }

  /**
   * 跟随鼠标移动更新拖选范围。
   * @param event - 鼠标移动事件
   * @example
   * mouseMove(event) // 拖选中更新选区终点
   */
  function mouseMove(event: MouseEvent) {
    updateRightDrag(event)
    const drag = mouseSelection
    if (!drag) return
    if (!(event.buttons & primaryMouseButtonMask)) {
      mouseSelection = undefined
      return
    }
    drag.lastMove = { clientX: event.clientX, clientY: event.clientY }
    if (event.clientX !== drag.x || event.clientY !== drag.y) drag.moved = true
    if (drag.mode === 'manual') updateAltDrag(drag)
  }

  /**
   * 按 Alt 拖动的起点和当前位置更新选区。
   * @param drag - 本次拖选的起点和最近一次移动
   */
  function updateAltDrag(drag: MouseSelection) {
    if (!drag.startCaret || !drag.lastMove || !drag.moved) return
    const end = caretInRoot(drag.root, drag.lastMove)
    if (end) applyDragSelection(drag.root, drag.startCaret, end)
  }

  /**
   * 查找指针下的文本插入点。
   * @param root - 选区容器
   * @param event - 提供指针坐标
   * @returns 容器内的插入点，越界时无结果
   */
  function caretInRoot(root: HTMLElement, event: MousePoint) {
    if (!root.contains(document.elementFromPoint(event.clientX, event.clientY))) return
    const caret = document.caretPositionFromPoint(event.clientX, event.clientY)
    if (caret && root.contains(caret.offsetNode)) return caret
  }

  /**
   * 按右键拖动的距离更新选区。
   * @param event - 鼠标移动事件
   * @example
   * updateRightDrag(event) // 右键拖动时调整选区
   */
  function updateRightDrag(event: MouseEvent) {
    const press = rightPress
    const start = press?.dragStart
    if (!press || !start || (event.buttons & (primaryMouseButtonMask | secondaryMouseButtonMask)) !== secondaryMouseButtonMask) return
    if (!press.usedForSelection && Math.hypot(event.clientX - start.x, event.clientY - start.y) < rightDragThreshold) return

    const end = caretInRoot(press.root, event)
    if (!end) return
    if (!press.usedForSelection && end.offsetNode === start.caret.offsetNode && end.offset === start.caret.offset) return
    if (applyDragSelection(press.root, start.caret, end)) press.usedForSelection = true
  }

  /**
   * 在容器内选中两处插入点之间的文字。
   * @param root - 选区边界
   * @param start - 按下时的插入点
   * @param end - 拖到的插入点
   * @returns 是否成功设置选区
   * @example
   * applyDragSelection(root, start, end) // 起点越界时返回 false
   */
  function applyDragSelection(root: HTMLElement, start: CaretPosition, end: CaretPosition) {
    const { offsetNode: anchor, offset } = start
    if (!root.contains(anchor)) return false

    if (isEditor(anchor)) {
      if (end.offsetNode !== anchor || anchor.selectionStart === null) return false
      if (document.activeElement !== anchor) anchor.focus({ preventScroll: true })
      anchor.setSelectionRange(Math.min(offset, end.offset), Math.max(offset, end.offset), end.offset < offset ? 'backward' : 'forward')
    } else {
      if (!(anchor instanceof window.Text) || !(end.offsetNode instanceof window.Text) || offset > anchor.length) return false
      document.getSelection()?.setBaseAndExtent(anchor, offset, end.offsetNode, end.offset)
    }
    return true
  }

  /**
   * 清除禁止拖选时编辑器仍留下的选区。
   * Chromium 的原生文本输入选区可能绕过 selectstart。
   */
  function clearEditorDragSelection() {
    if (mouseSelection?.moved && mouseSelection.mode === 'blocked' && document.activeElement === mouseSelection.editor) {
      const selection = document.getSelection()
      if (selection?.toString()) selection.modify('move', 'forward', 'character')
    }
  }

  /**
   * 松开鼠标时结束对应的拖选。
   * @param event - 鼠标松开事件
   */
  function mouseUp(event: MouseEvent) {
    if (event.button === 2 && rightPress) rightPress.dragStart = undefined
    if (event.button !== 0) return
    clearEditorDragSelection()
    mouseSelection = undefined
  }

  function selectStart(event: Event) {
    if (mouseSelection?.mode === 'manual' || (mouseSelection?.mode === 'blocked' && !mouseSelection.editor)) {
      event.preventDefault()
    }
  }

  function dragStart(event: DragEvent) {
    if (mouseSelection?.mode === 'manual' && event.composedPath().includes(mouseSelection.root)) event.preventDefault()
  }

  /**
   * 右键拖选后阻止菜单弹出。Windows Edge 在右键松开时派发菜单，左键可能已经松开。
   * @param event - 右键菜单事件
   */
  function contextMenu(event: MouseEvent) {
    if (event.button !== 2) return
    if (rightPress?.usedForSelection && event.composedPath().includes(rightPress.root)) event.preventDefault()
    rightPress = undefined
  }

  /**
   * 识别单独按下的 Alt，组合键会取消这次记录。
   * @param event - 键盘按下事件
   * @example
   * altDown(event) // 单独按下 Alt 时记住这次操作
   */
  function altDown(event: KeyboardEvent) {
    if (event.key !== 'Alt') {
      altTapPending = false
      altTapDeadline = 0
      return
    }
    if (event.repeat || event.ctrlKey || event.metaKey || event.shiftKey) return
    if (!mouseSelection && !Array.from(roots).some(root => root.matches(':hover'))) return
    altTapPending = true
    event.preventDefault()
  }

  /**
   * 松开 Alt 时，允许原本被禁止的拖选继续。还没按下鼠标时，可在一秒内开始拖选。
   * @param event - 键盘松开事件
   * @example
   * altUp(event) // 单独松开 Alt 后可开始拖选
   */
  function altUp(event: KeyboardEvent) {
    if (event.key !== 'Alt' || !altTapPending) return
    altTapPending = false
    event.preventDefault()
    if (mouseSelection) {
      if (mouseSelection.mode === 'blocked') {
        mouseSelection.mode = 'manual'
        updateAltDrag(mouseSelection)
      }
      return
    }
    altTapDeadline = window.performance.now() + altTapWindowMs
  }

  /** 窗口失焦时清除拖选和按键记录。 */
  function blur() {
    rightPress = undefined
    altTapPending = false
    altTapDeadline = 0
    mouseSelection = undefined
  }

  document.addEventListener('mousedown', mouseDown, options)
  document.addEventListener('mousemove', mouseMove, options)
  document.addEventListener('mouseup', mouseUp, options)
  document.addEventListener('contextmenu', contextMenu, options)
  document.addEventListener('selectstart', selectStart, options)
  document.addEventListener('dragstart', dragStart, options)
  document.addEventListener('selectionchange', clearEditorDragSelection, options)
  window.addEventListener('keydown', altDown, options)
  window.addEventListener('keyup', altUp, options)
  window.addEventListener('blur', blur, { signal: listeners.signal })

  return {
    /**
     * 加入选区容器，最后一个容器退出时移除文档监听。
     * @param root - 接收拖选的容器
     * @returns 移除这个容器的函数
     * @example
     * const remove = selection.addRoot(article) // 移除时调用 remove()
     */
    addRoot(root: HTMLElement) {
      roots.add(root)
      return () => {
        roots.delete(root)
        if (rightPress?.root === root) rightPress = undefined
        if (mouseSelection?.root === root) mouseSelection = undefined
        if (roots.size === 0) {
          listeners.abort()
          documentSelections.delete(document)
        }
      }
    },
  }
}
