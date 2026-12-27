/**
 * 结构覆盖层显示存活组件的真实边界与用途。
 *
 * 逐框白色模糊遮罩承载标注，隐藏选择不改写原样式来源或事件。
 *
 * 只在查看开启期间测量，避免普通界面承担持续绘制开销。
 */
import {
  createState,
  source,
  createRenderEffect,
  onCleanup,
  onMount,
  val,
  For,
} from '@/foundation'
import { useBrowserAnimationFrame } from '@/capabilities/browser/window/animation-frame/hook'
import { declareTokenStyles } from '@/style-system'
import { absolute, fixed } from '../../../plugins/kits/position/position'
import { Piv } from '../../../Piv/Piv'
import {
  componentBoundaries,
  type ComponentBoundary,
} from './ComponentIdentityMarker'
import './StructureViewOverlay.style'

/** 一帧中的真实边界，单位为视口像素。 */
interface BoundaryFrame {
  boundary: ComponentBoundary
  rectangles: DOMRect[]
}

/** 共用同一真实矩形的遮罩宿主，首矩形的组件标注在框内排列。 */
interface BoundaryGroup {
  rectangle: DOMRect
  labels: ComponentBoundary[]
  maskClip: string
}

const boundaryColors = ['#758c9f', '#72928e', '#8c829d', '#818b96']

/**
 * 在原生顶层绘制结构，保留底层控件的点击、焦点与原生浮层行为。
 * @param props - 用于切换结构视图的按钮
 * @returns 结构查看层
 * @example
 * <StructureViewOverlay control={button} /> // 绘制组件边界
 */
export function StructureViewOverlay(props: { control: HTMLButtonElement }) {
  let surface!: HTMLDivElement
  let canvas!: HTMLCanvasElement
  const measurement = createState({
    frames: [] as BoundaryFrame[],
    controlBounds: new DOMRect(),
  })
  const animationFrame = useBrowserAnimationFrame()
  const displayValues = new Map<ComponentBoundary, boolean | undefined>()
  const frameGroups = source(measurement, ({ frames, controlBounds }) =>
    groupBoundaryFrames(readDisplayedFrames(frames, displayValues), controlBounds),
  )
  const hiddenElements = new Set<Element>()
  const hiddenText = new Highlight()

  /**
   * 同步隐藏边界的元素、顶层浮层与文本范围，恢复已退出的元素。
   * @param hiddenFrames - 本帧需要隐藏的边界
   * @example
   * updateHiddenNodes([]) // 恢复全部隐藏内容
   */
  const updateHiddenNodes = (hiddenFrames: BoundaryFrame[]) => {
    const nextHiddenElements = new Set<Element>()
    hiddenText.clear()
    for (const frame of hiddenFrames) {
      for (const node of readBoundaryNodes(frame.boundary)) {
        if (node instanceof Element) {
          nextHiddenElements.add(node)
          node.querySelectorAll('[popover]:popover-open,dialog:modal').forEach(surface => nextHiddenElements.add(surface))
        } else if (node instanceof Text) {
          const range = document.createRange()
          range.selectNodeContents(node)
          hiddenText.add(range)
        }
      }
    }
    for (const element of hiddenElements) {
      if (!nextHiddenElements.has(element))
        element.removeAttribute('data-structure-view-hidden')
    }
    hiddenElements.clear()
    for (const element of nextHiddenElements) {
      element.setAttribute('data-structure-view-hidden', '')
      hiddenElements.add(element)
    }
  }

  /**
   * 读取当前真实位置并安排下一帧，跟随滚动、布局与动态子树。
   * @example
   * updateFrame() // 下一帧跟随滚动更新边框
   */
  const updateFrame = () => {
    const currentFrames = readBoundaryFrames()
    const hiddenFrames = currentFrames.filter(
      frame => displayValues.get(frame.boundary) === false,
    )
    updateHiddenNodes(hiddenFrames)
    const controlBounds = props.control.getBoundingClientRect()
    drawBoundaries(
      canvas,
      readDisplayedFrames(currentFrames, displayValues),
      controlBounds,
    )
    measurement.set({ frames: currentFrames, controlBounds })
    animationFrame.request(updateFrame)
  }

  /**
   * 新浮层开启后把查看层恢复到其上方，不改变业务浮层的开关状态。
   * @param event - 原生浮层状态变化
   */
  const followPopover = (event: Event) => {
    if (event.target === surface || !(event.target instanceof HTMLElement))
      return
    if ((event as ToggleEvent).newState !== 'open') return
    surface.hidePopover()
    surface.showPopover()
  }

  // 显示定位层并注册隐藏区域的高亮
  onMount(() => {
    surface.showPopover()
    CSS.highlights.set('uikit-structure-view-hidden', hiddenText)
    document.addEventListener('toggle', followPopover, true)
    animationFrame.request(updateFrame)
  })
  // 注销监听并清理定位层
  onCleanup(() => {
    document.removeEventListener('toggle', followPopover, true)
    for (const element of hiddenElements)
      element.removeAttribute('data-structure-view-hidden')
    if (CSS.highlights.get('uikit-structure-view-hidden') === hiddenText)
      CSS.highlights.delete('uikit-structure-view-hidden')
  })

  return (
    <Piv
      class="StructureViewOverlay"
      use={fixed({ inset: 0 })}
      htmlProps={{ 'popover': 'manual', 'aria-hidden': 'true' }}
      domRef={element => {
        surface = element
      }}
    >
      <Piv
        as="canvas"
        use={absolute({ inset: 0, zIndex: 1 })}
        domRef={element => {
          canvas = element
        }}
      />
      <For each={val(measurement.frames).map(frame => frame.boundary)}>
        {boundary => {
          createRenderEffect(boundary.readDescriptionDisplay, display => {
            displayValues.set(boundary, display)
          })
          onCleanup(() => displayValues.delete(boundary))
          return undefined
        }}
      </For>
      <For
        each={frameGroups}
      >
        {group => (
          <Piv
            class="frame"
            use={absolute({ left: group.rectangle.left, top: group.rectangle.top })}
            style={{
              'width': `${group.rectangle.width}px`,
              'height': `${group.rectangle.height}px`,
              ...declareTokenStyles({ 'structure-view-mask-clip': group.maskClip }),
            }}
          >
            <Piv class="labels">
              <For each={group.labels}>
                {boundary => (
                  <Piv as="span" class="label">
                    {boundary.readLabel()}
                  </Piv>
                )}
              </For>
            </Piv>
          </Piv>
        )}
      </For>
    </Piv>
  )
}

/**
 * 显式 false 隐藏自身及后代；undefined 表示暂无标注或来源待定，只跳过自身。
 * 因此无说明的组织组件不会挡住其中已命名的组件。
 * @param frames - 当前组件范围
 * @param displayValues - 各边界的显隐设置
 * @returns 过滤隐藏子树后的画框列表
 * @example
 * readDisplayedFrames(frames, displayValues) // 隐藏父组件时连同后代一起过滤
 */
function readDisplayedFrames(
  frames: BoundaryFrame[],
  displayValues: Map<ComponentBoundary, boolean | undefined>,
): BoundaryFrame[] {
  const hiddenRanges = frames
    .filter(frame => displayValues.get(frame.boundary) === false)
    .map(
    // 用组件的起止标记确定隐藏范围
    frame => {
      const range = document.createRange()
      range.setStartBefore(frame.boundary.start)
      range.setEndAfter(frame.boundary.end)
      return range
    })
  return frames.filter(
    // 排除不显示或被隐藏范围覆盖的组件
    frame =>
      displayValues.get(frame.boundary) === true &&
      !hiddenRanges.some(
        range => range.comparePoint(frame.boundary.start, 0) === 0,
      ),
  )
}

/**
 * 只绘制全部真实矩形的冷灰描边，白色模糊由逐框伪元素承担。
 * Canvas位于遮罩上方，FAB区域继续留空。
 * @param canvas - 绘制边界的画布
 * @param frames - 要描边的真实范围
 * @param controlBounds - 需要避开的按钮区域
 * @example
 * drawBoundaries(canvas, frames, controlBounds) // 绘制各组件的轮廓
 */
function drawBoundaries(
  canvas: HTMLCanvasElement,
  frames: BoundaryFrame[],
  controlBounds: DOMRect,
) {
  const bounds = canvas.getBoundingClientRect()
  const pixelRatio = window.devicePixelRatio
  const width = Math.round(bounds.width * pixelRatio)
  const height = Math.round(bounds.height * pixelRatio)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const context = canvas.getContext('2d')!
  const horizontalScale = width / bounds.width
  const verticalScale = height / bounds.height
  context.setTransform(
    horizontalScale,
    0,
    0,
    verticalScale,
    -bounds.x * horizontalScale,
    -bounds.y * verticalScale,
  )
  context.clearRect(bounds.x, bounds.y, bounds.width, bounds.height)
  context.lineWidth = 1.5
  for (const frame of frames) {
    context.strokeStyle = boundaryColors[frame.boundary.colorIndex]
    for (const rectangle of frame.rectangles) {
      context.strokeRect(
        rectangle.x,
        rectangle.y,
        rectangle.width,
        rectangle.height,
      )
    }
  }
  context.clearRect(
    controlBounds.x - 2,
    controlBounds.y - 2,
    controlBounds.width + 4,
    controlBounds.height + 4,
  )
}

/**
 * 将存活组件的可见真实范围转换成一帧画框。
 * @returns 当前可见的组件范围列表
 * @example
 * readBoundaryFrames() // 读取当前帧的真实位置
 */
function readBoundaryFrames(): BoundaryFrame[] {
  const frames: BoundaryFrame[] = []
  for (const boundary of componentBoundaries) {
    if (
      !boundary.start.isConnected ||
      boundary.start.parentNode !== boundary.end.parentNode
    )
      continue
    const rectangles = readBoundaryRectangles(boundary).filter(
      // 只保留有面积且进入视口的矩形
      rectangle =>
        rectangle.width > 0 &&
        rectangle.height > 0 &&
        rectangle.bottom > 0 &&
        rectangle.right > 0 &&
        rectangle.top < window.innerHeight &&
        rectangle.left < window.innerWidth,
    )
    frames.push({ boundary, rectangles })
  }
  return frames.sort(
  // 按组件起始标记的文档顺序排列
  (first, second) =>
    first.boundary.start.compareDocumentPosition(second.boundary.start) &
    Node.DOCUMENT_POSITION_FOLLOWING
      ? -1
      : 1,
  )
}

/**
 * 按真实矩形合并宿主并保留父到子的顺序，名称只出现在各组件的首矩形。
 * @param frames - 待合并的组件范围
 * @param controlBounds - 按钮占用的区域
 * @returns 按矩形合并的标签和边框
 * @example
 * groupBoundaryFrames(frames, controlBounds) // 位置和尺寸都相同的矩形共用边框
 */
function groupBoundaryFrames(frames: BoundaryFrame[], controlBounds: DOMRect): BoundaryGroup[] {
  const groups = new Map<string, BoundaryGroup>()
  for (const frame of frames) {
    // 按矩形位置和尺寸归并重叠边框
    frame.rectangles.forEach((rectangle, index) => {
      const key = `${rectangle.x},${rectangle.y},${rectangle.width},${rectangle.height}`
      let group = groups.get(key)
      if (!group) {
        group = { rectangle, labels: [], maskClip: readMaskClip(rectangle, controlBounds) }
        groups.set(key, group)
      }
      if (index === 0) group.labels.push(frame.boundary)
    })
  }
  return [...groups.values()]
}

/**
 * 只在伪元素自身裁出FAB交集，保留宿主与Overlay的页面背景采样。
 * @param rectangle - 当前组件矩形
 * @param controlBounds - 按钮矩形
 * @returns 遮罩裁剪路径
 * @example
 * readMaskClip(rectangle, controlBounds) // 裁掉与按钮重合的部分
 */
function readMaskClip(rectangle: DOMRect, controlBounds: DOMRect): string {
  const left = Math.max(0, controlBounds.left - 2 - rectangle.left)
  const top = Math.max(0, controlBounds.top - 2 - rectangle.top)
  const right = Math.min(
    rectangle.width,
    controlBounds.right + 2 - rectangle.left,
  )
  const bottom = Math.min(
    rectangle.height,
    controlBounds.bottom + 2 - rectangle.top,
  )
  if (left >= right || top >= bottom) return 'none'
  return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${left}px ${top}px, ${right}px ${top}px, ${right}px ${bottom}px, ${left}px ${bottom}px, ${left}px ${top}px)`
}

/**
 * 读取哨兵间的元素与文本；原生浮层单独保留其视口位置。
 * @param boundary - 起止哨兵和组件信息
 * @returns 边界内的可见矩形列表
 * @example
 * readBoundaryRectangles(boundary) // 取得文本和元素的实际范围
 */
function readBoundaryRectangles(boundary: ComponentBoundary): DOMRect[] {
  const rectangles: DOMRect[] = []
  for (const current of readBoundaryNodes(boundary)) {
    if (current instanceof Element) {
      rectangles.push(...current.getClientRects())
      for (const popover of current.querySelectorAll(
        '[popover]:popover-open',
      )) {
        rectangles.push(...popover.getClientRects())
      }
    } else if (current instanceof Text && current.textContent?.trim()) {
      const range = document.createRange()
      range.selectNodeContents(current)
      rectangles.push(...range.getClientRects())
    }
  }
  return rectangles
}

/**
 * 只收集边界内的真实直接根，保留表格、选项和裸文本的原结构。
 * @param boundary - 组件的起止标记
 * @returns 边界内的直接根节点
 * @example
 * readBoundaryNodes(boundary) // 保留裸文本节点
 */
function readBoundaryNodes(boundary: ComponentBoundary): Node[] {
  if (
    !boundary.start.isConnected ||
    boundary.start.parentNode !== boundary.end.parentNode
  )
    return []
  const nodes: Node[] = []
  let current = boundary.start.nextSibling
  while (current && current !== boundary.end) {
    nodes.push(current)
    current = current.nextSibling
  }
  return nodes
}
