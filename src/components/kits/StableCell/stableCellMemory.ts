/**
 * StableCell 的共享尺寸控制对象。
 *
 * 汇合自然测量、同类估计与历史记录，向布局消费者发布尺寸变化。
 *
 * 让未挂载内容也有占位依据，共享尺寸观察与记录。
 */
import { getOrInsert } from '@edsolater/fnkit'
import { getElementSizeMemory } from '@/capabilities/sizeMemory/sizeMemory'

/** 内容在两个尺寸分组中的稳定身份。 */
export interface StableCellIdentity {
  /** 宽度所属分组。 */
  widthKey: string
  /** 同组内独立贡献者；可以是表头或一项记录。 */
  source: string
  /** 高度所属分组；表头可省略。 */
  heightKey?: string
}

/** 已测或估计的完整分组尺寸。 */
export interface StableCellSizes {
  /** 与请求宽度分组顺序一致。 */
  widths: number[]
  /** 与请求高度分组顺序一致。 */
  heights: number[]
}

/** 记录的布局作用域；格式由现有消费者保持。 */
export interface StableCellScope {
  /** 宽度记忆作用域。 */
  width: string
  /** 高度记忆作用域。 */
  height: string
}

/**
 * 取不折行的文字宽度与各视觉行联合宽度中的最大值。
 * @param content - 格子内容
 * @param fontContext - 已设置根字体的画布上下文
 * @returns 文本的自然宽度
 * @example
 * measureTextWidth(content, fontContext) // 包括同一行的多个文本片段
 */
function measureTextWidth(content: HTMLElement, fontContext: CanvasRenderingContext2D) {
  /** 自然内容的各文字片段。 */
  const range = document.createRange()
  /** 在当前字体下测量连续文字的真实横向范围。 */
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT)
  /** 各视觉行的横向联合范围。 */
  const lines = new Map<number, { left: number; right: number }>()
  /** 不受当前分配宽度折行影响的文字固有宽度。 */
  let intrinsicTextWidth = 0
  while (walker.nextNode()) {
    intrinsicTextWidth = Math.max(
      intrinsicTextWidth,
      fontContext.measureText(walker.currentNode.textContent ?? '').width,
    )
    range.selectNodeContents(walker.currentNode)
    for (const rect of range.getClientRects()) {
      /** 当前文字所在的视觉行。 */
      const line = Math.round(rect.top)
      /** 此行已经覆盖的横向范围。 */
      const previous = lines.get(line)
      lines.set(line, {
        left: Math.min(previous?.left ?? rect.left, rect.left),
        right: Math.max(previous?.right ?? rect.right, rect.right),
      })
    }
  }
  return Math.max(intrinsicTextWidth, ...[...lines.values()].map(line => line.right - line.left))
}

/**
 * 统计独立尺寸盒的自然宽度和不可压缩下限，排除随列宽伸展的块。
 * @param content - 格子内容
 * @returns 盒子的自然宽度与最小宽度
 * @example
 * measureBoxWidths(content) // 图像的固有宽度也约束最小列宽
 */
function measureBoxWidths(content: HTMLElement) {
  let intrinsicBoxWidth = 0
  /** 有独立宽度的盒子即使换行也不能缩短；普通内联文本可以折行。 */
  let minimumBoxWidth = 0
  for (const element of content.querySelectorAll('*')) {
    /** Typed OM 保留 auto / 百分比语义，避免把 used px 当作作者指定宽度。 */
    const $computedWidth = element.computedStyleMap().get('width')
    /** 替换内容即使是 block，也拥有独立于分配空间的固有尺寸。 */
    const replaced =
      element instanceof HTMLCanvasElement ||
      element instanceof HTMLImageElement ||
      element instanceof HTMLVideoElement
    /** 内联或替换内容的固有盒，以及明确尺寸盒，才提供独立横向贡献。 */
    const intrinsic =
      ($computedWidth instanceof CSSUnitValue && $computedWidth.unit === 'px') ||
      ($computedWidth instanceof CSSKeywordValue &&
        $computedWidth.value === 'auto' &&
        element instanceof HTMLElement &&
        (replaced || getComputedStyle(element).display.startsWith('inline')))
    if (!intrinsic) continue
    /** 独立尺寸盒子实际占据的横向空间，供计算自然列宽。 */
    const boxWidth = element.getBoundingClientRect().width
    intrinsicBoxWidth = Math.max(intrinsicBoxWidth, boxWidth)
    if (replaced || $computedWidth instanceof CSSUnitValue) {
      minimumBoxWidth = Math.max(minimumBoxWidth, boxWidth)
    }
  }
  return { intrinsicBoxWidth, minimumBoxWidth }
}

/**
 * 用同组实测均值补全未知列，整组缺样本时采用初始字体宽度。
 * @param widthKeys - 当前列顺序
 * @param widths - 实测自然宽度
 * @param categories - 各列所属类别
 * @param initialWidth - 无样本时的估计
 * @returns 按列排列的自然宽度
 * @example
 * estimateWidths(['a', 'b'], new Map([['a', 80]]), undefined, 40) // [80, 80]
 */
function estimateWidths(widthKeys: string[], widths: Map<string, number>, categories: string[] | undefined, initialWidth: number) {
  /** 同类样本只需总和与数量，避免复制样本及为每个未知项重复求和。 */
  const groups = new Map<string, { sum: number; count: number }>()
  for (const [index, key] of widthKeys.entries()) {
    const width = widths.get(key)
    if (width === undefined) continue
    const category = categories?.[index] ?? 'default'
    const group = getOrInsert(groups, category, () => ({ sum: 0, count: 0 }))
    group.sum += width
    group.count++
  }
  return widthKeys.map(
  // 按原列序补全缺失的宽度
  (key, index) => {
    const known = groups.get(categories?.[index] ?? 'default')
    return widths.get(key) ?? (known ? known.sum / known.count : initialWidth)
  })
}

/**
 * 汇集各格的实测和历史尺寸，结果变化时通过 onChange 通知布局读取。
 * 需要暂停布局时，调用方用 isPaused 暂缓测量和历史发布，解除暂停后调用 resumeMeasurements。
 * 格子卸载时只停止观察。数据真正移除后，用 retain 清掉对应的尺寸记录。
 * @param onChange - 尺寸变化后执行
 * @param isPaused - 当前是否暂停测量
 * @returns 共享的测量和尺寸查询方法
 * @example
 * const memory = createStableCellMemory(onChange, isPaused) // 把同一个 memory 交给需要共享尺寸的格子
 */
export function createStableCellMemory(onChange: () => void = () => {}, isPaused: () => boolean = () => false) {
  /** 当前布局的持久尺寸对象。 */
  let widthMemory: ReturnType<typeof getElementSizeMemory>
  /** 当前布局的高度记录。 */
  let heightMemory: ReturnType<typeof getElementSizeMemory>
  /** 防止旧作用域的异步历史覆盖新布局。 */
  let scopeRevision = 0
  /** 滚动中到达的持久尺寸只在恢复后应用，并再次核对所属作用域。 */
  let restoreHistory: (() => void) | undefined
  /** 当前作用域身份。 */
  let scope: StableCellScope | undefined
  /** 最新保留身份，异步历史到达时同样受其约束。 */
  let retained: { widths: Set<string>; heights: Set<string>; sources: Set<string> } | undefined

  /**
   * 按最新的列和来源筛选宽度，历史恢复与主动清理共用同一条件。
   * @param identity - 包含宽度分组和来源的记录键
   * @returns 当前布局是否保留该宽度
   */
  function keepWidth(identity: string) {
    const [key, source] = JSON.parse(identity) as string[]
    return !retained || (retained.widths.has(key) && retained.sources.has(source))
  }

  /**
   * 高度记录依赖对应列的宽度条件，行列都在时才能复用。
   * @param identity - 包含高度分组与宽度分组的记录键
   * @returns 当前布局是否保留该高度
   */
  function keepHeight(identity: string) {
    const [key, widthKey] = JSON.parse(identity) as string[]
    return !retained || (retained.heights.has(key) && retained.widths.has(widthKey))
  }

  /** 需要重新测量自然内容的格子，暂停期间继续收集其变化。 */
  const dirty = new Set<HTMLElement>()
  /** 开批时确定工作量，后续通知留给下一批，避免连续输入推迟本次发布。 */
  let batch: { remaining: number; widths: boolean; heights: Set<string | undefined> } | undefined
  /** 外框或内容有变化、需要比较过渡起止尺寸的格子。其他格子无需读取外框。 */
  const resized = new Set<HTMLElement>()
  /** 当前挂载内容及其布局身份。 */
  const entries = new Map<
    HTMLElement,
    {
      content: HTMLElement
      identity: StableCellIdentity
      mutationObserver: MutationObserver
      inlineInsets?: number
      blockInsets?: number
    }
  >()
  /** 被观察节点到 StableCell 根的关联。 */
  const roots = new Map<Element, HTMLElement>()
  /** 等待测量的动画帧。 */
  let frame = 0
  /** 宽度占位估计，初值 1px 也标记尚未取得字体样本。 */
  let $initialWidth = 1
  /** 首次测量前按常见单行内容预留空间，首个字体样本到达后再校准。 */
  let $initialHeight = 32
  /** 根的前一尺寸，供真实宽高过渡使用。 */
  const $previousSizes = new WeakMap<HTMLElement, { width: number; height: number }>()
  /** 当前进行的尺寸动画。 */
  const animations = new Map<Element, Animation>()
  /** 已退出的控制器不再安排工作。 */
  let disposed = false
  /** 同一控制器复用字体测量上下文。 */
  const fontContext = document.createElement('canvas').getContext('2d')!

  /**
   * 记录单格自然尺寸，并用首次实测字体校准未知格子的估计。
   * @param root - 等待测量的格子外框
   * @param changes - 本批剩余测量数、宽度变化标记和高度变化的分组
   * @example
   * measureCell(root, changes) // 记录格子尺寸及其影响的布局
   */
  function measureCell(root: HTMLElement, changes: NonNullable<typeof batch>) {
    // 尺寸通知可能晚于节点离开文档，此时只解除观察。
    if (!root.isConnected) {
      release(root)
      return
    }
    /** 当前内容及根样式。 */
    const entry = entries.get(root)!
    /** 外框内边距和字体，不读取分配框作为自然尺寸。 */
    const css = getComputedStyle(root)
    fontContext.font = css.font
    const textWidth = measureTextWidth(entry.content, fontContext)
    /** 外框横向额外空间。 */
    const $horizontalInsets =
      parseFloat(css.paddingLeft) +
      parseFloat(css.paddingRight) +
      parseFloat(css.borderLeftWidth) +
      parseFloat(css.borderRightWidth)
    /** 外框纵向额外空间。 */
    const $verticalInsets =
      parseFloat(css.paddingTop) +
      parseFloat(css.paddingBottom) +
      parseFloat(css.borderTopWidth) +
      parseFloat(css.borderBottomWidth)
    /** 初始样本使用真实字体，避免向调用方索要预设格宽。 */
    const calibrated = $initialWidth === 1
    if (calibrated) {
      // 首个字体样本足够估算首屏，无需再等后续分片。
      changes.remaining = 1
      /** 字体的可读宽度样本。 */
      $initialWidth = fontContext.measureText('000000000000').width
      $initialHeight = parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.2
      $initialHeight += $verticalInsets
    }
    const { content, identity } = entry
    const { intrinsicBoxWidth, minimumBoxWidth } = measureBoxWidths(content)
    const naturalWidth = Math.max(textWidth, intrinsicBoxWidth)
    /** 可换行的文本让出空间；单行文本和独立尺寸盒须能完整显示。 */
    const contentMinimum = css.textWrapMode === 'nowrap' ? naturalWidth : minimumBoxWidth
    const width = Math.ceil(Math.max(naturalWidth + $horizontalInsets, $initialWidth))
    const minimumWidth = Math.ceil(contentMinimum + $horizontalInsets)
    const widthChanged = widthMemory.remember(JSON.stringify([identity.widthKey, identity.source]), width)
    const minimumChanged = widthMemory.remember(
      JSON.stringify([identity.widthKey, identity.source, 'minimum']), minimumWidth,
    )
    // 列宽和首次字体估计可能影响多列和未知行的高度。
    changes.widths ||= calibrated || widthChanged || minimumChanged
    if (identity.heightKey !== undefined) {
      const height = Math.ceil(content.offsetHeight + $verticalInsets)
      const constraint = Math.round(root.getBoundingClientRect().width)
      if (heightMemory.remember(JSON.stringify([identity.heightKey, identity.widthKey, String(constraint)]), height)) {
        changes.heights.add(identity.heightKey)
      }
    }
  }

  /**
   * 布局提交后统一读取外框终点，再启动需要的尺寸过渡。
   * @example
   * animateResizedCells() // 让本次布局变化涉及的格子一起开始过渡
   */
  function animateResizedCells() {
    /** 先读完本批受影响外框的自然尺寸，再开始动画，避免读写交错改变其他格子的起点。 */
    const $sizeTransitions = Array.from(resized,
    // 在启动任何动画前记录各格起点和终点
    root => {
      /** 自然布局已经分配给这个格子的终点边框。 */
      const rect = root.getBoundingClientRect()
      /** 动画结束后的宽高，也是下一次变化的起点。 */
      const $nextSize = { width: rect.width, height: rect.height }
      /** 先前已发布的空间。 */
      const $previousSize = $previousSizes.get(root)
      $previousSizes.set(root, $nextSize)
      return { root, $previousSize, $nextSize }
    })
    resized.clear()
    for (const { root, $previousSize, $nextSize } of $sizeTransitions) {
      if (!$previousSize || ($previousSize.width === $nextSize.width && $previousSize.height === $nextSize.height)) continue
      // 高度按分配宽度记忆。即使内容盒宽度固定，也要在新宽度稳定后补测。
      if (Math.round($previousSize.width) !== Math.round($nextSize.width)) dirty.add(root)
      /** 从前次可见尺寸过渡到当前自然布局，保留格子内容完整显示的终态。 */
      const animation = root.animate(
        [
          { width: String($previousSize.width) + 'px', height: String($previousSize.height) + 'px' },
          { width: 'auto', height: 'auto' },
        ],
        { duration: 160, easing: 'ease-out' },
      )
      animations.set(root, animation)
      /**
       * 动画结束后续做过渡期间累计的布局和内容变化。
       */
      const complete = () => {
        if (animations.get(root) !== animation) return
        animations.delete(root)
        schedule()
      }
      animation.onfinish = complete
      animation.oncancel = complete
    }
  }

  /**
   * 分帧记录自然尺寸，有变化时在批末通知布局一次。首个字体样本单独发布，供首屏估算。
   * @example
   * measure() // 批量更新实测尺寸
   */
  const measure = () => {
    frame = 0
    if (animations.size || isPaused()) return
    batch ??= { remaining: dirty.size, widths: false, heights: new Set() }
    /** 自然测量同样分片，不让整批新内容一次占满动画帧。 */
    const started = performance.now()
    for (const root of dirty) {
      dirty.delete(root)
      measureCell(root, batch)
      if (--batch.remaining === 0 || performance.now() - started >= 1) break
    }
    if (batch.remaining && dirty.size) {
      schedule()
      return
    }
    const changes = batch
    batch = undefined
    if (changes.widths || changes.heights.size) {
      // 列宽变化可能让其他列换行。仅高度变化时，同组格子一起过渡。
      for (const [root, { identity }] of entries) {
        if (changes.widths || changes.heights.has(identity.heightKey) || dirty.has(root)) resized.add(root)
      }
      onChange()
    }
    // 等已排队的布局提交后再读终点，让动画在同一帧生效。
    queueMicrotask(() => {
      animateResizedCells()
      schedule()
    })
  }

  /**
   * 合并当前观察波，实际测量留到下一帧。
   */
  const schedule = () => {
    if ((dirty.size || resized.size) && !disposed && !frame && !animations.size && !isPaused()) {
      frame = requestAnimationFrame(measure)
    }
  }

  /**
   * 共享尺寸观察器，区分自身空间变化和自然内容变化。
   */
  const observer = new ResizeObserver(records => {
    for (const record of records) {
      /** 当前通知所属的 StableCell 根。 */
      const root = roots.get(record.target)
      // 跳过动画自身的外框通知，保留期间发生的内容变化。
      if (!root || animations.has(record.target)) continue
      if (record.target !== root) {
        dirty.add(root)
        continue
      }
      resized.add(root)
      // 内边距或边框也计入自然尺寸。单纯分配更多行高时，两盒的差不变。
      const entry = entries.get(root)!
      const outer = record.borderBoxSize[0]
      const inner = record.contentBoxSize[0]
      const inlineInsets = outer.inlineSize - inner.inlineSize
      const blockInsets = outer.blockSize - inner.blockSize
      if (inlineInsets !== entry.inlineInsets || blockInsets !== entry.blockInsets) dirty.add(root)
      entry.inlineInsets = inlineInsets
      entry.blockInsets = blockInsets
    }
    schedule()
  })

  /**
   * 真实 DOM 退出时解除全部观察，不让离开的节点继续进入自然测量。
   * @param root - 离开的容器
   * @example
   * release(root) // 停止观察该容器
   */
  const release = (root: HTMLElement) => {
    /** 此格的观察范围只有根和自然内容，离开视口时可以直接解除这两项。 */
    const entry = entries.get(root)
    if (!entry) return
    const animation = animations.get(root)
    animations.delete(root)
    animation?.cancel()
    entry.mutationObserver.disconnect()
    entries.delete(root)
    dirty.delete(root)
    resized.delete(root)
    for (const element of [root, entry.content]) {
      observer.unobserve(element)
      roots.delete(element)
    }
    if (animation) schedule()
  }

  return {
    release,
    /**
     * 调用方解除暂停后，交付当前作用域等待恢复的历史尺寸，并安排测量暂停期间有变化的格子。
     */
    resumeMeasurements() {
      /** 这次恢复会消费待发布的历史记录。 */
      const restore = restoreHistory
      restoreHistory = undefined
      restore?.()
      schedule()
    },
    /**
     * 判断是否已测过字体，避免按初始的 1px 估算整张表。
     * @returns 字体样本宽度超过 1px 时为 true
     */
    get measured() {
      return $initialWidth > 1
    },
    /**
     * 切换有效布局条件并恢复对应历史；本次实测始终优先。
     * @param next - 新的布局条件
     * @example
     * memory.use(next) // 切换布局，异步恢复历史尺寸
     */
    use(next: StableCellScope) {
      if (scope?.width === next.width && scope.height === next.height) return
      scope = next
      batch = undefined
      /** 本次历史恢复所属的代次。 */
      const revision = ++scopeRevision
      widthMemory = getElementSizeMemory(next.width)
      heightMemory = getElementSizeMemory(next.height)
      void Promise.all([widthMemory.loaded, heightMemory.loaded]).then(
      // 只恢复当前作用域仍在等待的历史尺寸
      ([widths, heights]) => {
        // 旧布局读取历史记录可能更慢，别让迟到的结果覆盖当前布局。
        if (disposed || revision !== scopeRevision) return
        /**
         * 恢复当前布局的历史尺寸。暂停期间可能换过布局，写入前再核对一次。
         * @example
         * applyHistory() // 补上还没实测的历史尺寸
         */
        function applyHistory() {
          if (disposed || revision !== scopeRevision) return
          widthMemory.restore(widths && Object.fromEntries(Object.entries(widths).filter(([key]) => keepWidth(key))))
          heightMemory.restore(heights && Object.fromEntries(Object.entries(heights).filter(([key]) => keepHeight(key))))
          onChange()
        }
        if (isPaused()) restoreHistory = applyHistory
        else applyHistory()
      })
      for (const root of entries.keys()) dirty.add(root)
      schedule()
    },
    /**
     * 估算缺失的尺寸。宽度用同组平均宽度，高度用已知高度的平均值。
     * 没有样本时用初始尺寸。
     * @param widthKeys - 宽度分组
     * @param heightKeys - 高度分组
     * @param options - 用 groups 指定宽度分组，可用 allocateWidths 重新分配宽度
     * @returns 按输入顺序排列的宽度和高度
     * @example
     * memory.read(['name', 'city'], heightKeys) // 未分组时，若只测过 name，city 沿用它的宽度
     */
    read(
      widthKeys: string[],
      heightKeys: string[],
      options: { groups?: string[];
        /**
         * 分配各列宽度。
         * @param natural - 各列的自然宽度
         * @param minimum - 各列的最小宽度
         * @returns 按列排列的目标宽度
         */
        allocateWidths?: (natural: number[], minimum: number[]) => number[]
      } = {},
    ): StableCellSizes {
      /** 各宽度分组的最大自然贡献。 */
      const widths = new Map<string, number>()
      /** 同一列所有已测内容都能完整显示所需的最小宽度。 */
      const minimumWidths = new Map<string, number>()
      for (const [identity, size] of Object.entries(widthMemory?.sizes ?? {})) {
        /** 当前贡献的宽度分组。 */
        const [key, , kind] = JSON.parse(identity) as string[]
        /** 下限只约束本列的分配，不能混入未知列的自然宽度估计。 */
        const target = kind === 'minimum' ? minimumWidths : widths
        target.set(key, Math.max(target.get(key) ?? 0, size))
      }
      const $estimatedWidths = estimateWidths(widthKeys, widths, options.groups, $initialWidth)
      /** 完整布局分配只影响占位及高度条件，不写回自然宽度记录。 */
      const $resolvedWidths = options.allocateWidths?.(
        $estimatedWidths,
        widthKeys.map(key => minimumWidths.get(key) ?? 0),
      ) ?? $estimatedWidths
      /**
       * 高度记忆的有效宽度条件。
       */
      const $widthByKey = new Map(widthKeys.map((key, index) => [key, Math.round($resolvedWidths[index])]))
      /** 各高度分组的最大自然贡献。 */
      const heights = new Map<string, number>()
      for (const [identity, size] of Object.entries(heightMemory?.sizes ?? {})) {
        /** 测量时的宽度分组及约束。 */
        const [key, widthKey, constraint] = JSON.parse(identity) as string[]
        if ($widthByKey.get(widthKey) === Number(constraint)) heights.set(key, Math.max(heights.get(key) ?? 0, size))
      }
      /**
       * 当前高度分组已有样本。
       */
      const knownHeights = heightKeys.flatMap(key => (heights.has(key) ? [heights.get(key)!] : []))
      /** 未测高度项的估计。 */
      const $estimatedHeight = knownHeights.length
        ? knownHeights.reduce((sum, size) => sum + size, 0) / knownHeights.length
        : $initialHeight
      return { widths: $resolvedWidths, heights: heightKeys.map(key => heights.get(key) ?? $estimatedHeight) }
    },
    /**
     * 只遗忘真正退出的数据身份；离屏不会调用此方法。
     * @param widthKeys - 仍有效的宽度标识
     * @param heightKeys - 仍有效的高度标识
     * @param sources - 仍存在的数据来源
     */
    retain(widthKeys: Set<string>, heightKeys: Set<string>, sources: Set<string>) {
      retained = { widths: widthKeys, heights: heightKeys, sources }
      for (const key of Object.keys(widthMemory.sizes)) if (!keepWidth(key)) widthMemory.forget(key)
      for (const key of Object.keys(heightMemory.sizes)) if (!keepHeight(key)) heightMemory.forget(key)
    },
    /**
     * 跟踪内容的自然尺寸。停止观察后，仍保留测量记录。
     * @param root - 被测容器
     * @param content - 提供自然尺寸的内容
     * @param identity - 本次测量所属的分组
     * @returns 停止本次观察的函数
     * @example
     * memory.observe(root, content, identity) // 内容尺寸变化时更新记录
     */
    observe(root: HTMLElement, content: HTMLElement, identity: StableCellIdentity) {
      /** 固定分配空间内，文字、画布固有尺寸或内容样式改变仍需重新测量。 */
      const mutationObserver = new MutationObserver(() => {
        dirty.add(root)
        // 内容变动可能先于外框的 ResizeObserver 通知，过渡仍从本帧的真实起点开始。
        resized.add(root)
        schedule()
      })
      entries.set(root, { content, identity, mutationObserver })
      mutationObserver.observe(root, {
        childList: true, characterData: true, subtree: true,
        attributeFilter: ['width', 'height', 'style', 'class'],
      })
      if (root.isConnected && !$previousSizes.has(root)) {
        /** 首次观察从已显示的实际外框开始，下一次尺寸变化才有正确的动画起点。 */
        const rect = root.getBoundingClientRect()
        $previousSizes.set(root, { width: rect.width, height: rect.height })
      }
      roots.set(root, root)
      roots.set(content, root)
      observer.observe(root)
      observer.observe(content)
      dirty.add(root)
      schedule()
      return () => release(root)
    },
    /**
     * 释放控制器的观察与待发布工作，保留可复用的持久记录。
     * @example
     * memory.dispose() // 停止观察，保留已保存的尺寸
     */
    dispose() {
      disposed = true
      scopeRevision++
      restoreHistory = undefined
      cancelAnimationFrame(frame)
      observer.disconnect()
      for (const { mutationObserver } of entries.values()) mutationObserver.disconnect()
      for (const animation of animations.values()) animation.cancel()
      animations.clear()
      entries.clear()
      roots.clear()
      dirty.clear()
      resized.clear()
    },
  }
}

/** StableCell 可共享的普通对象尺寸控制器。 */
export type StableCellMemory = ReturnType<typeof createStableCellMemory>
