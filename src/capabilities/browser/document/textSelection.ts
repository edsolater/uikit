/** 控制 UIKit 根中的鼠标拖选，按住 Alt 时交给浏览器选字。 */

const editingInputTypes = ['text', 'search', 'url', 'tel', 'email', 'password', 'number']

type MouseSelection = {
  root: EventTarget
  editor?: HTMLInputElement | HTMLTextAreaElement
  x: number
  y: number
  moved: boolean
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
  const roots = new Set<EventTarget>()
  const listeners = new AbortController()
  const options = { capture: true, signal: listeners.signal }
  let mouseSelection: MouseSelection | undefined
  let altPressed = false

  function mouseDown(event: MouseEvent) {
    if (event.button !== 0) return
    altPressed = event.altKey
    const path = event.composedPath()
    const root = path.find(target => roots.has(target))
    mouseSelection = undefined
    if (!root) return

    const target = path[0]
    const editor =
      !altPressed &&
      (target instanceof window.HTMLTextAreaElement ||
        (target instanceof window.HTMLInputElement && editingInputTypes.includes(target.type)))
        ? target
        : undefined
    mouseSelection = { root, editor, x: event.clientX, y: event.clientY, moved: false }
    if (editor && event.detail > 1) event.preventDefault()
  }

  function mouseMove(event: MouseEvent) {
    if (!mouseSelection?.editor) return
    if (event.clientX !== mouseSelection.x || event.clientY !== mouseSelection.y) mouseSelection.moved = true
  }

  // Chromium 的原生文本输入选区可能绕过 selectstart。
  function clearEditorDragSelection() {
    if (mouseSelection?.moved && !altPressed && document.activeElement === mouseSelection.editor) {
      const selection = document.getSelection()
      if (selection?.toString()) selection.modify('move', 'forward', 'character')
    }
  }

  function mouseUp(event: MouseEvent) {
    if (event.button !== 0) return
    clearEditorDragSelection()
    mouseSelection = undefined
  }

  function selectStart(event: Event) {
    if (mouseSelection && !altPressed && !mouseSelection.editor) event.preventDefault()
  }

  function altDown(event: KeyboardEvent) {
    if (event.key !== 'Alt') return
    altPressed = true
    if (mouseSelection) mouseSelection.editor = undefined
  }

  function altUp(event: KeyboardEvent) {
    if (event.key === 'Alt') altPressed = false
  }

  function blur() {
    altPressed = false
    mouseSelection = undefined
  }

  document.addEventListener('mousedown', mouseDown, options)
  document.addEventListener('mousemove', mouseMove, options)
  document.addEventListener('mouseup', mouseUp, options)
  document.addEventListener('selectstart', selectStart, options)
  document.addEventListener('selectionchange', clearEditorDragSelection, options)
  window.addEventListener('keydown', altDown, options)
  window.addEventListener('keyup', altUp, options)
  window.addEventListener('blur', blur, { signal: listeners.signal })

  return {
    addRoot(root: HTMLElement) {
      roots.add(root)
      return () => {
        roots.delete(root)
        if (mouseSelection?.root === root) mouseSelection = undefined
        if (roots.size === 0) {
          listeners.abort()
          documentSelections.delete(document)
        }
      }
    },
  }
}
