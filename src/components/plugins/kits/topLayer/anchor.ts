/**
 * Top Layer 提升前留在原布局中的影子，同时也是尺寸 Anchor。
 *
 * 原元素进入 Top Layer 后不再占据普通布局槽位；影子接替该槽位，并通过
 * CSS Anchor Positioning 把布局计算得到的 border-box 尺寸提供给原元素。
 */
export interface TopLayerAnchor {
  name: string
  /**
   * 移除当前顶层记录。
   */
  remove(): void
}

interface LogicalSize {
  inline: number
  block: number
}

interface InlineDeclaration {
  property: string
  value: string
  priority: string
}

let anchorSequence = 0

const layoutProperties = [
  'display',
  'position',
  'inset',
  'margin-block-start',
  'margin-block-end',
  'margin-inline-start',
  'margin-inline-end',
  'align-self',
  'justify-self',
  'order',
  'flex-grow',
  'flex-shrink',
  'flex-basis',
  'grid-column-start',
  'grid-column-end',
  'grid-row-start',
  'grid-row-end',
]

/** 影子直接继承原元素算出的轮廓，不为 Top Layer 另造固定形状。 */
const shapeProperties = [
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-right-radius',
  'border-bottom-left-radius',
  'corner-top-left-shape',
  'corner-top-right-shape',
  'corner-bottom-right-shape',
  'corner-bottom-left-shape',
  'border-shape',
]

/**
 * 在原位置创建锚点，保留元素升层前的布局空间。
 * @param source - 即将升到顶层的元素
 * @returns 锚点名称和移除方法
 * @example
 * createTopLayerAnchor(source) // 原位置保留占位
 */
export function createTopLayerAnchor(source: HTMLElement): TopLayerAnchor {
  const ownerDocument = source.ownerDocument
  const ownerWindow = ownerDocument.defaultView
  if (!ownerWindow) throw new Error('Top Layer 元素必须属于浏览器窗口')

  const sourceStyle = ownerWindow.getComputedStyle(source)
  const sourceSize = readBorderBoxSize(source, sourceStyle)
  const naturalSize = readNaturalSize(source, sourceSize)
  const anchor = ownerDocument.createElement('div')
  const name = `--uikit-top-layer-anchor-${++anchorSequence}`

  anchor.className = 'top-layer-anchor'
  anchor.setAttribute('aria-hidden', 'true')
  anchor.inert = true
  anchor.style.setProperty('anchor-name', name)
  copyComputedProperties(sourceStyle, anchor.style, layoutProperties)
  // 非定位元素以 relative 建立绘制参考，保留原布局位置。
  if (sourceStyle.position === 'static') {
    anchor.style.position = 'relative'
    anchor.style.inset = 'auto'
  }
  anchor.style.boxSizing = 'border-box'
  anchor.style.inlineSize = `${sourceSize.inline}px`
  anchor.style.blockSize = `${sourceSize.block}px`
  copyComputedProperties(sourceStyle, anchor.style, shapeProperties)
  source.before(anchor)

  preserveLayoutSize(anchor, sourceSize, naturalSize)

  return {
    name,
    remove() {
      anchor.remove()
    },
  }
}

/**
 * Anchor 用自然尺寸参与父级排布，再继续承接 Grid/Flex 分配的伸缩空间。
 * 直接把伸缩后的最终尺寸写回布局，会把上一次布局输出变成下一次布局输入。
 * @param anchor - 占位锚点
 * @param sourceSize - 升层前的实际尺寸
 * @param naturalSize - 未分配剩余空间时的尺寸
 * @example
 * preserveLayoutSize(anchor, sourceSize, naturalSize) // 让锚点参与原有布局
 */
function preserveLayoutSize(
  anchor: HTMLElement,
  sourceSize: LogicalSize,
  naturalSize: LogicalSize,
): void {
  const style = anchor.ownerDocument.defaultView!.getComputedStyle(anchor)
  const inlineEdges = readEdges([
    style.paddingInlineStart,
    style.paddingInlineEnd,
    style.borderInlineStartWidth,
    style.borderInlineEndWidth,
  ])
  const blockEdges = readEdges([
    style.paddingBlockStart,
    style.paddingBlockEnd,
    style.borderBlockStartWidth,
    style.borderBlockEndWidth,
  ])

  anchor.style.contain = 'size'
  anchor.style.containIntrinsicInlineSize = `${Math.max(0, naturalSize.inline - inlineEdges)}px`
  anchor.style.containIntrinsicBlockSize = `${Math.max(0, naturalSize.block - blockEdges)}px`

  if (sizeChanged(sourceSize.inline, naturalSize.inline))
    anchor.style.inlineSize = 'auto'
  if (sizeChanged(sourceSize.block, naturalSize.block))
    anchor.style.blockSize = 'auto'
}

/**
 * 读取元素没有接受 Grid/Flex 剩余空间时的尺寸。
 * 测量只在当前同步任务中临时改变自身排布输入，浏览器绘制前即完整恢复。
 * @param source - 要测量的元素
 * @param sourceSize - 当前实际尺寸
 * @returns 元素自然尺寸
 * @example
 * readNaturalSize(source, sourceSize) // 排除父布局额外分配的空间
 */
function readNaturalSize(
  source: HTMLElement,
  sourceSize: LogicalSize,
): LogicalSize {
  const ownerWindow = source.ownerDocument.defaultView!
  const parent = source.parentElement
  if (!parent) return sourceSize

  const parentStyle = ownerWindow.getComputedStyle(parent)
  if (parentStyle.display.includes('grid')) {
    return {
      inline: measureSize(source, { 'justify-self': 'start' }).inline,
      block: measureSize(source, { 'align-self': 'start' }).block,
    }
  }

  if (parentStyle.display.includes('flex')) {
    const baseSize = measureSize(source, {
      'flex-grow': '0',
      'flex-shrink': '0',
      'flex-basis': 'auto',
    })
    const crossSize = measureSize(source, { 'align-self': 'start' })
    const mainAxisIsInline = parentStyle.flexDirection.startsWith('row')

    return mainAxisIsInline
      ? { inline: baseSize.inline, block: crossSize.block }
      : { inline: crossSize.inline, block: baseSize.block }
  }

  return sourceSize
}

/**
 * 临时应用样式测量元素，测完恢复原样。
 * @param source - 目标元素
 * @param declarations - 测量期间覆盖的样式
 * @returns 测得的逻辑尺寸
 * @example
 * measureSize(source, declarations) // 测完还原内联样式
 */
function measureSize(
  source: HTMLElement,
  declarations: Record<string, string>,
): LogicalSize {
  const previousDeclarations = Object.keys(declarations).map(
  // 保存源节点的样式值和优先级
  property => ({
    property,
    value: source.style.getPropertyValue(property),
    priority: source.style.getPropertyPriority(property),
  }))

  for (const [property, value] of Object.entries(declarations)) {
    source.style.setProperty(property, value, 'important')
  }

  const style = source.ownerDocument.defaultView!.getComputedStyle(source)
  const size = readBorderBoxSize(source, style)
  restoreInlineDeclarations(source.style, previousDeclarations)
  return size
}

/**
 * 读取含内边距和边框的逻辑尺寸。
 * @param source - 被测元素
 * @param style - 浏览器计算出的样式
 * @returns 边框盒的两个方向尺寸
 * @example
 * readBorderBoxSize(source, style) // 包含边框和内边距
 */
function readBorderBoxSize(
  source: HTMLElement,
  style: CSSStyleDeclaration,
): { inline: number; block: number } {
  const inline = readResolvedSize(style.inlineSize)
  const block = readResolvedSize(style.blockSize)
  const horizontalWritingMode = style.writingMode.startsWith('horizontal')

  return {
    inline: resolveBorderBoxSize(
      inline,
      horizontalWritingMode ? source.offsetWidth : source.offsetHeight,
      style.boxSizing,
      [
        style.paddingInlineStart,
        style.paddingInlineEnd,
        style.borderInlineStartWidth,
        style.borderInlineEndWidth,
      ],
    ),
    block: resolveBorderBoxSize(
      block,
      horizontalWritingMode ? source.offsetHeight : source.offsetWidth,
      style.boxSizing,
      [
        style.paddingBlockStart,
        style.paddingBlockEnd,
        style.borderBlockStartWidth,
        style.borderBlockEndWidth,
      ],
    ),
  }
}

function readResolvedSize(value: string): number | undefined {
  return value.endsWith('px') ? Number.parseFloat(value) : undefined
}

/**
 * 换算边框盒尺寸，无法解析时用实测值。
 * @param resolvedSize - 已解析的尺寸
 * @param fallbackSize - 实测备用值
 * @param boxSizing - 盒模型
 * @param edges - 两侧内边距和边框的各项宽度
 * @returns 包含边框的尺寸
 */
function resolveBorderBoxSize(
  resolvedSize: number | undefined,
  fallbackSize: number,
  boxSizing: string,
  edges: string[],
): number {
  if (resolvedSize === undefined) return fallbackSize
  return addBoxEdges(resolvedSize, boxSizing, edges)
}

/**
 * 给内容盒尺寸补上内边距和边框。
 * @param size - 原尺寸
 * @param boxSizing - 盒模型
 * @param edges - 两侧内边距和边框的各项宽度
 * @returns 边框盒尺寸
 */
function addBoxEdges(size: number, boxSizing: string, edges: string[]): number {
  if (boxSizing === 'border-box') return size
  return edges.reduce(
    (total, edge) => total + (readResolvedSize(edge) ?? 0),
    size,
  )
}

function readEdges(edges: string[]): number {
  return edges.reduce((total, edge) => total + (readResolvedSize(edge) ?? 0), 0)
}

function sizeChanged(current: number, natural: number): boolean {
  return Math.abs(current - natural) >= 0.1
}

/**
 * 把选定的计算样式复制到目标。
 * @param source - 读取样式的位置
 * @param target - 写入样式的位置
 * @param properties - 要复制的字段名
 */
function copyComputedProperties(
  source: CSSStyleDeclaration,
  target: CSSStyleDeclaration,
  properties: string[],
): void {
  for (const property of properties) {
    target.setProperty(property, source.getPropertyValue(property))
  }
}

/**
 * 恢复临时修改前的内联样式。
 * @param style - 要恢复的样式对象
 * @param declarations - 原有声明和优先级
 */
function restoreInlineDeclarations(
  style: CSSStyleDeclaration,
  declarations: InlineDeclaration[],
): void {
  for (const { property, value, priority } of declarations) {
    if (value) style.setProperty(property, value, priority)
    else style.removeProperty(property)
  }
}
