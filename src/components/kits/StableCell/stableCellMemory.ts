/**
 * StableCell 的共享尺寸控制对象。
 *
 * 汇合自然测量、同类估计与历史记录，向布局消费者发布尺寸变化。
 *
 * 让未挂载内容也有占位依据，共享尺寸观察与记录。
 */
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
 * 创建普通对象尺寸控制器；消费者订阅变化后读取对应分组的尺寸。
 * 组件卸载只解除观察，身份实际退出时由 retain 遗忘贡献。
 */
export function createStableCellMemory(onChange: () => void = () => {}) {
  /** 当前布局的持久尺寸对象。 */
  let widthMemory: ReturnType<typeof getElementSizeMemory>
  /** 当前布局的高度记录。 */
  let heightMemory: ReturnType<typeof getElementSizeMemory>
  /** 防止旧作用域的异步历史覆盖新布局。 */
  let scopeRevision = 0
  /** 当前作用域身份。 */
  let scope: StableCellScope | undefined
  /** 最新保留身份，异步历史到达时同样受其约束。 */
  let retained: { widths: Set<string>; heights: Set<string>; sources: Set<string> } | undefined
  /** 等待合并测量的内容。 */
  const dirty = new Set<HTMLElement>()
  /** 当前挂载内容及其布局身份。 */
  const entries = new Map<
    HTMLElement,
    { content: HTMLElement; identity: StableCellIdentity; contentObserver: MutationObserver }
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
  const animations = new Map<HTMLElement, Animation>()
  /** 动画结束后的测量只更新自然基线。 */
  let isUpdatingBaseline = false
  /** 内容在过渡中改变时，终态仍需为这次真实变化启动过渡。 */
  let hasPendingContentChange = false
  /** 已退出的控制器不再安排工作。 */
  let disposed = false
  /** 同一控制器复用字体测量上下文。 */
  const fontContext = document.createElement('canvas').getContext('2d')!

  /**
   * 将一批内容的自然尺寸写入同一份记录，再通知消费者更新几何。
   */
  const measure = () => {
    frame = 0
    /** 自然测量同样分片，不让整批新内容一次占满动画帧。 */
    const started = performance.now()
    /** 首批字体样本本身也改变未知项估计，缓存贡献相同仍需发布。 */
    let bootstrapped = false
    /** 本批读阶段取得的尺寸，读完后才发布写入。 */
    const measurements: {
      identity: StableCellIdentity
      width: number
      minimumWidth: number
      height: number
      constraint: number
    }[] = []
    for (const root of dirty) {
      dirty.delete(root)
      // ResizeObserver 会递送退出时的尺寸通知；离开文档的根已不具备自然测量条件。
      if (!root.isConnected) {
        release(root)
        continue
      }
      /** 当前内容及根样式。 */
      const entry = entries.get(root)!
      /** 外框内边距和字体，不读取分配框作为自然尺寸。 */
      const css = getComputedStyle(root)
      fontContext.font = css.font
      /** 自然内容的各文字片段。 */
      const range = document.createRange()
      /** 在当前字体下测量连续文字的真实横向范围。 */
      const walker = document.createTreeWalker(entry.content, NodeFilter.SHOW_TEXT)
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
      if ($initialWidth === 1) {
        /** 字体的可读宽度样本。 */
        $initialWidth = fontContext.measureText('000000000000').width
        $initialHeight = parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.2
        $initialHeight += $verticalInsets
        bootstrapped = true
      }
      /**
       * 只计入独立尺寸的盒子；auto 块和百分比内容随分配宽度撑开，不能反写成自然最小宽。
       * 保持内容正常伸展，让图表继续取得完整分配宽度。
       */
      let intrinsicBoxWidth = 0
      /** 有独立宽度的盒子即使换行也不能缩短；普通内联文本可以折行。 */
      let minimumBoxWidth = 0
      for (const element of entry.content.querySelectorAll('*')) {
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
        const boxWidth = element.getBoundingClientRect().width
        intrinsicBoxWidth = Math.max(intrinsicBoxWidth, boxWidth)
        if (replaced || $computedWidth instanceof CSSUnitValue) {
          minimumBoxWidth = Math.max(minimumBoxWidth, boxWidth)
        }
      }
      /** 内容固有宽度，包含无文字图形。 */
      const naturalWidth = Math.max(
        intrinsicTextWidth,
        ...[...lines.values()].map(line => line.right - line.left),
        intrinsicBoxWidth,
      )
      /** 可换行的文本让出空间；单行文本和独立尺寸盒须能完整显示。 */
      const contentMinimum = css.textWrapMode === 'nowrap' ? naturalWidth : minimumBoxWidth
      measurements.push({
        identity: entry.identity,
        width: Math.ceil(Math.max(naturalWidth + $horizontalInsets, $initialWidth)),
        minimumWidth: Math.ceil(contentMinimum + $horizontalInsets),
        height: Math.ceil(entry.content.offsetHeight + $verticalInsets),
        constraint: Math.round(root.getBoundingClientRect().width),
      })
      if (performance.now() - started >= 1) break
    }
    /** 本批是否改变有效尺寸。 */
    let changed = bootstrapped
    for (const item of measurements) {
      changed =
        widthMemory.remember(JSON.stringify([item.identity.widthKey, item.identity.source]), item.width) || changed
      changed = widthMemory.remember(
        JSON.stringify([item.identity.widthKey, item.identity.source, 'minimum']), item.minimumWidth,
      ) || changed
      if (item.identity.heightKey !== undefined)
        changed =
          heightMemory.remember(
            JSON.stringify([item.identity.heightKey, item.identity.widthKey, String(item.constraint)]),
            item.height,
          ) || changed
    }
    if (changed) onChange()
    if (dirty.size) {
      schedule()
      return
    }
    /** 同一次自然布局的全部空间先读取，再统一启动过渡。 */
    const $sizeTransitions = [...entries.keys()].map(root => {
      const rect = root.getBoundingClientRect()
      const $nextSize = { width: rect.width, height: rect.height }
      /** 先前已发布的空间。 */
      const $previousSize = $previousSizes.get(root)
      $previousSizes.set(root, $nextSize)
      return { root, $previousSize, $nextSize }
    })
    const $shouldAnimateSize = !isUpdatingBaseline || hasPendingContentChange
    isUpdatingBaseline = false
    hasPendingContentChange = false
    for (const { root, $previousSize, $nextSize } of $sizeTransitions) {
      if (
        $shouldAnimateSize &&
        $previousSize &&
        ($previousSize.width !== $nextSize.width || $previousSize.height !== $nextSize.height)
      ) {
        const animation = root.animate(
          [
            { width: String($previousSize.width) + 'px', height: String($previousSize.height) + 'px' },
            { width: 'auto', height: 'auto' },
          ],
          { duration: 160, easing: 'ease-out' },
        )
        animations.set(root, animation)
        /** 所有格子回到自然布局后再合并观察结果。 */
        const complete = () => {
          animations.delete(root)
          if (!animations.size) {
            isUpdatingBaseline = true
            for (const element of entries.keys()) dirty.add(element)
            schedule()
          }
        }
        animation.onfinish = complete
        animation.oncancel = complete
      }
    }
  }

  /**
   * 合并当前观察波，实际测量留到下一帧。
   */
  const schedule = () => {
    if (!disposed && !frame && !animations.size) frame = requestAnimationFrame(measure)
  }

  /**
   * 共享尺寸观察器，区分自身空间变化和自然内容变化。
   */
  const observer = new ResizeObserver(records => {
    for (const record of records) {
      /** 当前通知所属的 StableCell 根。 */
      const root = roots.get(record.target)!
      dirty.add(root)
    }
    schedule()
  })

  /**
   * 真实 DOM 退出时解除全部观察，不让离开的节点继续进入自然测量。
   */
  const release = (root: HTMLElement) => {
    animations.get(root)?.cancel()
    entries.get(root)?.contentObserver.disconnect()
    entries.delete(root)
    dirty.delete(root)
    for (const [element, owner] of roots)
      if (owner === root) {
        observer.unobserve(element)
        roots.delete(element)
      }
  }

  return {
    release,
    /** 首批真实样本是否已建立，冷启动不据 1px 种子扩建全表。 */
    get measured() {
      return $initialWidth > 1
    },
    /**
     * 切换有效布局条件并恢复对应历史；本次实测始终优先。
     */
    use(next: StableCellScope) {
      if (scope?.width === next.width && scope.height === next.height) return
      scope = next
      /** 本次历史恢复所属的代次。 */
      const revision = ++scopeRevision
      widthMemory = getElementSizeMemory(next.width)
      heightMemory = getElementSizeMemory(next.height)
      void Promise.all([widthMemory.loaded, heightMemory.loaded]).then(([widths, heights]) => {
        if (revision !== scopeRevision) return
        widthMemory.restore(
          widths &&
            Object.fromEntries(
              Object.entries(widths).filter(([identity]) => {
                /** 历史贡献的宽度分组和来源。 */
                const [key, source] = JSON.parse(identity) as string[]
                return !retained || (retained.widths.has(key) && retained.sources.has(source))
              }),
            ),
        )
        heightMemory.restore(
          heights &&
            Object.fromEntries(
              Object.entries(heights).filter(([identity]) => {
                /** 历史贡献的高度和宽度条件。 */
                const [key, widthKey] = JSON.parse(identity) as string[]
                return !retained || (retained.heights.has(key) && retained.widths.has(widthKey))
              }),
            ),
        )
        onChange()
      })
      for (const root of entries.keys()) dirty.add(root)
      schedule()
    },
    /**
     * 返回完整分组尺寸；未知项在尺寸能力内部使用同类均值。
     * 同类由消费者明确交付，顺序不代表类别；分配约束只影响占位与高度条件。
     */
    read(
      widthKeys: string[],
      heightKeys: string[],
      options: { groups?: string[]; allocateWidths?: (natural: number[], minimum: number[]) => number[] } = {},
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
      /** 消费者明确指定的同类宽度样本。 */
      const groups = new Map<string, number[]>()
      for (const [index, key] of widthKeys.entries())
        if (widths.has(key)) {
          /** 当前样本所属类别。 */
          const category = options.groups?.[index] ?? 'default'
          groups.set(category, [...(groups.get(category) ?? []), widths.get(key)!])
        }
      /**
       * 本次完整宽度结果。
       */
      const $estimatedWidths = widthKeys.map((key, index) => {
        /** 当前未知项可用的同类样本。 */
        const known = groups.get(options.groups?.[index] ?? 'default') ?? []
        /** 本项自然尺寸或同类估计。 */
        const $estimatedWidth =
          widths.get(key) ?? (known.length ? known.reduce((sum, size) => sum + size, 0) / known.length : $initialWidth)
        return $estimatedWidth
      })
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
     */
    retain(widthKeys: Set<string>, heightKeys: Set<string>, sources: Set<string>) {
      retained = { widths: widthKeys, heights: heightKeys, sources }
      for (const key of Object.keys(widthMemory.sizes)) {
        /** 宽度贡献所属分组与来源。 */
        const [widthKey, source] = JSON.parse(key) as string[]
        if (!widthKeys.has(widthKey) || !sources.has(source)) widthMemory.forget(key)
      }
      for (const key of Object.keys(heightMemory.sizes)) {
        /** 高度贡献所属分组。 */
        const [heightKey, widthKey] = JSON.parse(key) as string[]
        if (!heightKeys.has(heightKey) || !widthKeys.has(widthKey)) heightMemory.forget(key)
      }
    },
    /**
     * 登记自然内容；返回清理仅解除本次挂载，不删除记忆。
     */
    observe(root: HTMLElement, content: HTMLElement, identity: StableCellIdentity) {
      /** 固定分配空间内，文字、画布固有尺寸或内容样式改变仍需重新测量。 */
      const contentObserver = new MutationObserver(() => {
        if (animations.size || isUpdatingBaseline) hasPendingContentChange = true
        dirty.add(root)
        schedule()
      })
      entries.set(root, { content, identity, contentObserver })
      contentObserver.observe(content, {
        childList: true, characterData: true, subtree: true,
        attributeFilter: ['width', 'height', 'style', 'class'],
      })
      if (root.isConnected && !$previousSizes.has(root)) {
        const rect = root.getBoundingClientRect()
        $previousSizes.set(root, { width: rect.width, height: rect.height })
      }
      for (const element of [root, content]) {
        roots.set(element, root)
        observer.observe(element)
      }
      dirty.add(root)
      schedule()
      return () => release(root)
    },
    /**
     * 释放控制器的观察与待发布工作，保留可复用的持久记录。
     */
    dispose() {
      disposed = true
      scopeRevision++
      cancelAnimationFrame(frame)
      observer.disconnect()
      for (const { contentObserver } of entries.values()) contentObserver.disconnect()
      for (const root of entries.keys()) animations.get(root)?.cancel()
      entries.clear()
      roots.clear()
      dirty.clear()
    },
  }
}

/** StableCell 可共享的普通对象尺寸控制器。 */
export type StableCellMemory = ReturnType<typeof createStableCellMemory>
