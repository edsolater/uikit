/**
 * 页面内 Pointer 拖动事务。
 *
 * 持有从按下到放下或取消的一次指针交互，通过 Droppable 接收落点。默认移动来源元素，也可保留原位。
 *
 * 原生事件的捕获、默认行为与事务清理必须在当前指针调用中完成。
 */
import {
  createInternalDrag,
  findInternalDropTarget,
  type DragPoint,
  type InternalDrag,
  type InternalDropMatch,
} from '../../dragSession'
import { cssTokenName } from '@/style-system'
import { dragX, dragY } from './draggable.style'
import {
  createTopLayerController,
  type TopLayerController,
} from '../../topLayer/topLayer'

/** 已接入节点的一次拖动配置；激活距离以 CSS px 计。 */
export interface PointerDragOptions {
  target: HTMLElement
  id?: object
  payload: unknown
  moveSource?: boolean
  activationDistance: number
  activationJump: boolean
  /**
   * 判断节点能否参与拖放。
   * @returns 已启用时为真
   */
  enabled(): boolean
  /**
   * 通知拖动状态变化。
   * @param dragging - 是否正在拖动
   */
  onDraggingChange(dragging: boolean): void
}

/** 同步指针事务入口，开始、更新、结束与取消共用同一个会话。 */
export interface PointerDrag {
  /**
   * 开始拖动。
   * @param event - 触发拖动的指针事件
   */
  start(event: PointerEvent): void
  /**
   * 更新拖动位置。
   * @param event - 本次移动事件
   */
  moving(event: PointerEvent): void
  /**
   * 结束拖动。
   * @param event - 释放指针时的事件
   */
  end(event: PointerEvent): void
  /**
   * 取消本次拖动。
   * @param event - 触发取消的事件，主动取消时可省略
   */
  cancel(event?: PointerEvent): void
}

interface PointerInteraction {
  pointerId: number
  origin: DragPoint
  /** 本次交互独占的全局事件生命周期。 */
  events: AbortController
  /** undefined 表示已经按下，但尚未越过激活距离。 */
  active: ActiveDrag | undefined
  dropMatch: InternalDropMatch | undefined
}

interface ActiveDrag {
  drag: InternalDrag
  topLayer?: TopLayerController
  compensation: DragPoint
  translation: DragPoint
}

const interactiveSelector =
  'button, input, select, textarea, a, [contenteditable="true"]'

/**
 * 创建拖动会话。要在原指针事件里调用 start，才能及时阻止默认行为并捕获指针。
 * @param options - 拖动来源和交互规则
 * @returns 启动和取消拖动的控制器
 */
export function createPointerDrag(options: PointerDragOptions): PointerDrag {
  return new PointerDragSession(options)
}

/**
 * 每个 Draggable 独占一个会话，同一时刻最多持有一次指针交互。
 * 放下或取消后，同一实例还能开始下一次拖动。
 */
class PointerDragSession implements PointerDrag {
  private interaction: PointerInteraction | undefined

  /**
   * 保存拖动配置。按下后移动到指定距离才开始拖动，距离为 0 时立即开始。
   * @param options - 来源节点和交互规则
   */
  constructor(private options: PointerDragOptions) {}

  // 接受合法主指针按下，建立捕获与会话，达到条件时立即激活拖动
  start = (event: PointerEvent): void => {
    if (!this.canStart(event)) return

    this.clear()
    if (this.options.moveSource !== false) assertTargetTranslateAvailable(this.options.target)
    event.stopPropagation()
    this.options.target.setPointerCapture(event.pointerId)
    const interaction: PointerInteraction = {
      pointerId: event.pointerId,
      origin: pointOf(event),
      events: this.listenToPointer(),
      active: undefined,
      dropMatch: undefined,
    }
    this.interaction = interaction

    if (this.options.activationDistance === 0) {
      this.activate(interaction, interaction.origin)
      event.preventDefault()
    }
  }

  // 更新指针位置和命中目标，达到阈值后移动元素
  moving = (event: PointerEvent): void => {
    const interaction = this.match(event)
    if (!interaction) return

    const point = pointOf(event)
    if (!interaction.active) {
      if (distance(interaction.origin, point) < this.options.activationDistance)
        return
      this.activate(interaction, point)
    } else {
      this.moveSource(interaction, point)
    }

    event.preventDefault()
    this.updateDropTarget(interaction, event)
  }

  // 释放指针并将拖动内容交给目标
  end = (event: PointerEvent): void => {
    const interaction = this.match(event)
    if (!interaction) return

    const active = interaction.active
    if (!active) {
      this.clear()
      return
    }

    event.preventDefault()
    this.moveSource(interaction, pointOf(event))
    this.updateDropTarget(interaction, event)
    const acceptedTarget = interaction.dropMatch?.acceptable
      ? interaction.dropMatch.target
      : undefined

    // 先恢复 source 并结束 Top Layer、悬停和 Pointer Capture；
    // onDrop 随后可以立即改动 DOM。
    this.clear()
    acceptedTarget?.drop(active.drag, event)
  }

  // 取消当前拖动，不触发放下操作。传入事件时只取消对应的指针
  cancel = (event?: PointerEvent): void => {
    if (!event || this.match(event)) this.clear()
  }

  /**
   * 判断本次按下是否由启用的来源主体发起，排除内部独立交互控件。
   * @param event - 指针按下事件
   * @returns 本次按下能否开始拖动
   */
  private canStart(event: PointerEvent): boolean {
    return (
      this.options.enabled() &&
      event.isPrimary &&
      event.button === 0 &&
      !isInteractiveDescendant(event, this.options.target)
    )
  }

  /**
   * 建立拖动材料，仅在来源跟随指针时提升原始元素，按阈值规则确定起始位移。
   * @param interaction - 本次指针会话
   * @param point - 越过阈值时的位置
   * @example
   * this.activate(interaction, point) // 开始投放命中检测
   */
  private activate(interaction: PointerInteraction, point: DragPoint): void {
    const topLayer = this.options.moveSource === false ? undefined : createTopLayerController(this.options.target)
    try {
      topLayer?.enter()
    } catch (error) {
      this.clear()
      throw error
    }

    interaction.active = {
      drag: createInternalDrag(
        this.options.target,
        this.options.payload,
        this.options.id,
      ),
      topLayer,
      compensation: this.options.activationJump
        ? { x: 0, y: 0 }
        : activationCompensation(
            interaction.origin,
            point,
            this.options.activationDistance,
          ),
      translation: { x: 0, y: 0 },
    }
    this.moveSource(interaction, point)
    // 交互标识须在状态通知和 onDrop 前同步更新；Solid 2 的响应式属性提交会延后，
    // 因此当前由 activate/clear 直接设置和移除，不通过 dragging State 驱动。
    if (topLayer) this.options.target.setAttribute('data-interacting', 'true')
    this.options.onDraggingChange(true)
  }

  /**
   * 按当前指针与激活补偿更新来源元素的 CSS 位移。
   * @param interaction - 当前拖动会话
   * @param point - 指针当前位置
   * @example
   * this.moveSource(interaction, point) // 来源元素跟随移动
   */
  private moveSource(interaction: PointerInteraction, point: DragPoint): void {
    const active = interaction.active
    if (!active?.topLayer) return

    active.translation = {
      x: point.x - interaction.origin.x - active.compensation.x,
      y: point.y - interaction.origin.y - active.compensation.y,
    }
    this.options.target.style.setProperty(
      cssTokenName(dragX),
      `${active.translation.x}px`,
    )
    this.options.target.style.setProperty(
      cssTokenName(dragY),
      `${active.translation.y}px`,
    )
  }

  /**
   * 将当前指针命中交给接收目标，并在切换目标时结束上一份悬停。
   * @param interaction - 当前拖动会话
   * @param event - 用于命中检测的指针事件
   * @example
   * this.updateDropTarget(interaction, event) // 切换悬停目标
   */
  private updateDropTarget(
    interaction: PointerInteraction,
    event: PointerEvent,
  ): void {
    const drag = interaction.active?.drag
    if (!drag) return

    const nextMatch = findInternalDropTarget(drag, event)
    if (nextMatch?.target !== interaction.dropMatch?.target) {
      interaction.dropMatch?.target.leave()
    }
    interaction.dropMatch = nextMatch
    nextMatch?.target.hover(nextMatch.acceptable, drag, event)
  }

  /**
   * 取得同一 pointerId 的当前事务，其余指针不参与本会话。
   * @param event - 携带指针标识的事件
   * @returns 匹配的会话，其他指针无结果
   */
  private match(event: PointerEvent): PointerInteraction | undefined {
    return this.interaction?.pointerId === event.pointerId
      ? this.interaction
      : undefined
  }

  /**
   * 一次拖动离开单个元素的事件边界，因此后续事件由所属页面统一接管。
   * Pointer Capture 保留浏览器语义，Window 监听负责会话生命周期。
   * @returns 可中止整组页面监听的控制器
   * @example
   * this.listenToPointer().abort() // 移除这组页面监听
   */
  private listenToPointer(): AbortController {
    const ownerWindow = this.options.target.ownerDocument.defaultView
    if (!ownerWindow) throw new Error('Draggable 来源元素必须属于浏览器窗口')

    const events = new ownerWindow.AbortController()
    const listenerOptions = {
      capture: true,
      passive: false,
      signal: events.signal,
    } satisfies AddEventListenerOptions

    ownerWindow.addEventListener('pointermove', this.moving, listenerOptions)
    ownerWindow.addEventListener('pointerup', this.end, listenerOptions)
    ownerWindow.addEventListener('pointercancel', this.cancel, listenerOptions)
    this.options.target.addEventListener(
      'lostpointercapture',
      this.cancel,
      listenerOptions,
    )
    return events
  }

  /**
   * 释放本次事务的监听、提升、位移、指针捕获和拖动状态。
   * @example
   * this.clear() // 释放捕获并恢复元素
   */
  private clear(): void {
    const interaction = this.interaction
    if (!interaction) return
    this.interaction = undefined
    interaction.events.abort()

    interaction.dropMatch?.target.leave()
    if (interaction.active?.topLayer) {
      interaction.active.topLayer.leave()
      this.options.target.style.removeProperty(cssTokenName(dragX))
      this.options.target.style.removeProperty(cssTokenName(dragY))
      this.options.target.removeAttribute('data-interacting')
    }

    if (this.options.target.hasPointerCapture(interaction.pointerId)) {
      this.options.target.releasePointerCapture(interaction.pointerId)
    }
    if (interaction.active) {
      this.options.onDraggingChange(false)
    }
  }
}

/**
 * 读取指针在视口中的位置。
 * @param event - 本次指针事件
 * @returns 相对视口左上角的横纵坐标
 */
function pointOf(event: PointerEvent): DragPoint {
  return { x: event.clientX, y: event.clientY }
}

/**
 * 计算指针从按下位置移动了多远。
 * @param origin - 按下时的位置
 * @param point - 当前位置
 * @returns 两点间的直线距离，单位为 CSS 像素
 */
function distance(origin: DragPoint, point: DragPoint): number {
  return Math.hypot(point.x - origin.x, point.y - origin.y)
}

/**
 * 将激活距离换算为沿当前移动方向的补偿，避免事件采样间隔改变起始位移。
 * @param origin - 按下位置
 * @param point - 激活位置
 * @param activationDistance - 启动拖动所需距离
 * @returns 沿移动方向分摊到横纵轴的激活距离
 * @example
 * activationCompensation({ x: 0, y: 0 }, { x: 8, y: 0 }, 3) // { x: 3, y: 0 }
 */
function activationCompensation(
  origin: DragPoint,
  point: DragPoint,
  activationDistance: number,
): DragPoint {
  const movement = {
    x: point.x - origin.x,
    y: point.y - origin.y,
  }
  const movementDistance = Math.hypot(movement.x, movement.y)
  if (movementDistance === 0 || activationDistance === 0) return { x: 0, y: 0 }

  const ratio = activationDistance / movementDistance
  return {
    x: movement.x * ratio,
    y: movement.y * ratio,
  }
}

/**
 * 判断按下是否来自来源元素内部的独立交互控件。
 * @param event - 按下事件
 * @param target - 可拖动元素
 * @returns 是否应把操作留给内部控件
 * @example
 * isInteractiveDescendant(event, target) // 按在内部按钮上时保留按钮操作
 */
function isInteractiveDescendant(
  event: PointerEvent,
  target: HTMLElement,
): boolean {
  for (const eventTarget of event.composedPath()) {
    if (eventTarget === target) return false
    if (
      eventTarget instanceof HTMLElement &&
      eventTarget.matches(interactiveSelector)
    )
      return true
  }
  return false
}

/**
 * 确认来源没有占用拖动需要的 individual translate，否则同步拒绝开始。
 * @param target - 需要独占 translate 的拖动元素
 */
function assertTargetTranslateAvailable(target: HTMLElement): void {
  const ownerWindow = target.ownerDocument.defaultView
  if (!ownerWindow) throw new Error('Draggable 来源元素必须属于浏览器窗口')

  if (ownerWindow.getComputedStyle(target).translate !== 'none') {
    throw new Error('Draggable 来源元素不能预先占用 CSS translate')
  }
}
