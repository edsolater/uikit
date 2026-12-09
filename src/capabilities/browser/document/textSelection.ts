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

/** 已挂载的实际根共享一组文档监听；最后一个根退出时撤除。 */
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

function createDocumentSelection(document: Document, window: Window & typeof globalThis) {
  const roots = new Set<HTMLElement>()
  const listeners = new AbortController()
  const options = { capture: true, signal: listeners.signal }
  let mouseSelection: MouseSelection | undefined
  let altTapPending = false
  let altTapDeadline = 0
  let rightPress: RightPress | undefined

  function mouseDown(event: MouseEvent) {
    if (event.button !== 0 && event.button !== 2) return
    if (event.altKey) altTapPending = false
    const path = event.composedPath()
    const root = path.find((target): target is HTMLElement => target instanceof window.HTMLElement && roots.has(target))
    if (event.button === 2) {
      rightPress = undefined
      if (root && !(event.buttons & primaryMouseButtonMask)) {
        const caret = caretInRoot(root, event)
        rightPress = {
          root,
          dragStart: caret ? { caret, x: event.clientX, y: event.clientY } : undefined,
          usedForSelection: false,
        }
      }
      return
    }

    const altTapAllowsSelection = window.performance.now() < altTapDeadline
    altTapDeadline = 0
    mouseSelection = undefined
    const startedWithRightButton = (event.buttons & secondaryMouseButtonMask) !== 0
    if (rightPress && startedWithRightButton) {
      // 先收起右拖产生的选区，避免浏览器将接下来的左拖识别成拖放已选文字。
      const anchor = rightPress.dragStart?.caret.offsetNode
      if (rightPress.root === root && rightPress.usedForSelection && anchor) {
        if (anchor instanceof window.HTMLInputElement || anchor instanceof window.HTMLTextAreaElement) {
          const end = anchor.selectionEnd
          if (end !== null) anchor.setSelectionRange(end, end)
        } else {
          document.getSelection()?.removeAllRanges()
        }
      }
      rightPress.dragStart = undefined
      if (rightPress.root === root) rightPress.usedForSelection = true
    }
    if (!root) return
    const link = path.some(target => target instanceof window.HTMLAnchorElement && target.hasAttribute('href'))
    const manual = altTapAllowsSelection && !event.altKey && !startedWithRightButton && link
    const native = event.altKey || startedWithRightButton || (altTapAllowsSelection && !manual)
    const target = path[0]
    const editor =
      !native &&
      (target instanceof window.HTMLTextAreaElement ||
        (target instanceof window.HTMLInputElement && editingInputTypes.includes(target.type)))
        ? target
        : undefined
    mouseSelection = {
      root,
      mode: manual ? 'manual' : native ? 'native' : 'blocked',
      startCaret: native ? undefined : caretInRoot(root, event),
      editor,
      x: event.clientX,
      y: event.clientY,
      moved: false,
    }
    if (editor && event.detail > 1) event.preventDefault()
  }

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

  function updateAltDrag(drag: MouseSelection) {
    if (!drag.startCaret || !drag.lastMove || !drag.moved) return
    const end = caretInRoot(drag.root, drag.lastMove)
    if (end) applyDragSelection(drag.root, drag.startCaret, end)
  }

  function caretInRoot(root: HTMLElement, event: MousePoint) {
    if (!root.contains(document.elementFromPoint(event.clientX, event.clientY))) return
    const caret = document.caretPositionFromPoint(event.clientX, event.clientY)
    if (caret && root.contains(caret.offsetNode)) return caret
  }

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

  function applyDragSelection(root: HTMLElement, start: CaretPosition, end: CaretPosition) {
    const { offsetNode: anchor, offset } = start
    if (!root.contains(anchor)) return false

    if (anchor instanceof window.HTMLInputElement || anchor instanceof window.HTMLTextAreaElement) {
      if (end.offsetNode !== anchor || anchor.selectionStart === null) return false
      if (document.activeElement !== anchor) anchor.focus({ preventScroll: true })
      anchor.setSelectionRange(Math.min(offset, end.offset), Math.max(offset, end.offset), end.offset < offset ? 'backward' : 'forward')
    } else {
      if (!(anchor instanceof window.Text) || !(end.offsetNode instanceof window.Text) || offset > anchor.length) return false
      document.getSelection()?.setBaseAndExtent(anchor, offset, end.offsetNode, end.offset)
    }
    return true
  }

  // Chromium 的原生文本输入选区可能绕过 selectstart。
  function clearEditorDragSelection() {
    if (mouseSelection?.moved && mouseSelection.mode === 'blocked' && document.activeElement === mouseSelection.editor) {
      const selection = document.getSelection()
      if (selection?.toString()) selection.modify('move', 'forward', 'character')
    }
  }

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

  // Windows Edge 在右键松开时派发菜单，左键可能已经松开。
  function contextMenu(event: MouseEvent) {
    if (event.button !== 2) return
    if (rightPress?.usedForSelection && event.composedPath().includes(rightPress.root)) event.preventDefault()
    rightPress = undefined
  }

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
