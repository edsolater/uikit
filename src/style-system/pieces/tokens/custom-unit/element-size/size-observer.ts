/** 将 JSS 尺寸需求绑定到元素，并按真实测量目标共享观察。 */
import { getOrInsert, IdGenerator } from '@edsolater/fnkit'
import type { CSSConditionPath } from '../../../../condition'

const fieldIds = new IdGenerator('uikit-size')
const inlineSizeSelector = `[style*="/*${fieldIds.name}-"]`

/** 把实例来源标记放在 var() 内，随内联字段一起覆盖、恢复和移除。 */
export function markReference(css: string, index: number) {
  const marker = `/*${fieldIds.name}-${fieldIds.genID()}*/`
  return css.slice(0, index) + marker + css.slice(index)
}

/** 每对单位共享一个测量目标和一组宽高变量。 */
export interface SizeRequirement {
  target(element: HTMLElement): Element | null
  variables: readonly [width: string, height: string]
}

type Sizes = ReadonlySet<SizeRequirement>
type SizeSelectors = ReadonlyMap<string, Sizes>
type SizePair = readonly [width: string, height: string]
type Targets = Map<SizeRequirement, Element>

/** 匹配 CSS 语法位置，跳过转义、字符串和属性选择器。 */
function selectorParts(selector: string) {
  return selector.matchAll(/\\(?:[\da-f]{1,6}\s?|.)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\[(?:\\.|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\]"'\\])*\]|\/\*[\s\S]*?\*\/|::?[\w-]+|[(),&>+~]|\s+/gi)
}

/** 按 CSS 列表分支还原嵌套选择器，保留复合选择器和祖先关系。 */
function joinSelector(outer: string | undefined, inner: string) {
  const trim = (selector: string) => selector.trim()
  const branches: string[] = []
  let branch = ''
  let start = 0
  let depth = 0
  let hasAnchor = false
  const anchor = outer === undefined ? undefined : ':is(' + outer + ')'
  const finishBranch = (end: number) => {
    branch += inner.slice(start, end)
    branches.push(anchor && !hasAnchor ? anchor + ' ' + trim(branch) : trim(branch))
    branch = ''
    hasAnchor = false
  }
  for (const part of selectorParts(inner)) {
    const token = part[0]
    if (token === '(') depth++
    if (token === ')') depth--
    if (token === ',' && depth === 0) {
      finishBranch(part.index)
      start = part.index + 1
    } else if (token === '&') {
      if (!anchor) throw new Error('尺寸 Token 的嵌套选择器缺少外层主体：' + inner)
      branch += inner.slice(start, part.index) + anchor
      start = part.index + 1
      hasAnchor = true
    }
  }
  finishBranch(inner.length)
  return branches
}

const transientStates = new Set([
  ':active', ':hover', ':focus', ':focus-visible', ':focus-within',
  ':visited', ':target', ':target-within', ':open', ':popover-open',
  ':checked', ':indeterminate', ':valid', ':invalid', ':user-valid', ':user-invalid',
  ':in-range', ':out-of-range', ':placeholder-shown', ':autofill',
  ':fullscreen', ':modal', ':picture-in-picture',
])

/** 临时状态交给 CSS，保留选择器里的稳定条件和元素关系。 */
function observationSelector(selector: string) {
  const parts = [...selectorParts(selector)]
  let result = ''
  let start = 0
  for (let index = 0; index < parts.length; index++) {
    const { 0: raw, index: position } = parts[index]
    const token = raw.toLowerCase()
    if (token.startsWith('::') || /^:(before|after|first-line|first-letter)$/.test(token))
      throw new Error('尺寸 Token 无法测量伪元素：' + selector)
    if (transientStates.has(token)) {
      result += selector.slice(start, position) + ':is(*)'
      start = position + raw.length
    }
    if (![':not', ':is', ':where', ':has'].includes(token) || parts[index + 1]?.[0] !== '(') continue
    const open = parts[++index].index
    let depth = 1
    for (; depth && index + 1 < parts.length;) {
      const part = parts[++index][0]
      if (part === '(') depth++
      if (part === ')') depth--
    }
    if (depth) break
    const close = parts[index].index
    const inside = selector.slice(open + 1, close)
    const branches = joinSelector(undefined, inside).map(branch => ({
      original: branch,
      normalized: observationSelector(branch),
    }))
    // 负条件仅保留稳定的分支；临时状态改变时仍有机会使用这条样式。
    const kept = token === ':not'
      ? branches.filter(branch => branch.original === branch.normalized)
      : branches
    if (branches.every(branch => branch.original === branch.normalized)) continue
    result += selector.slice(start, position) +
      (kept.length ? raw + '(' + kept.map(branch => branch.normalized).join(', ') + ')' : ':is(*)')
    start = close + 1
  }
  return result + selector.slice(start)
}

/** 提交 CSS 前验证主体选择器，同一个主体只保留一份合并需求。 */
export function prepareSizeSelectors(
  document: Document,
  path: CSSConditionPath,
  sizes: Sizes,
  output: Map<string, Set<SizeRequirement>>,
): void {
  let branches: string[] = []
  for (const { header } of path) {
    const text = header.trim()
    if (/^@(layer|media|supports|container|starting-style)\b/i.test(text)) continue
    if (text.startsWith('@'))
      throw new Error('尺寸 Token 无法从样式地址确定元素：' + path.map(part => part.header).join(' → '))
    branches = joinSelector(branches.length ? branches.join(', ') : undefined, text)
  }
  if (!branches.length)
    throw new Error('尺寸 Token 需要可定位的元素选择器。')
  for (const branch of branches) {
    const selector = observationSelector(branch)
    if (!output.has(selector)) {
      // 空片段只校验选择器语法，不重复搜索实际文档。
      document.createDocumentFragment().querySelector(selector)
    }
    const requirements = getOrInsert(output, selector, () => new Set<SizeRequirement>())
    for (const size of sizes) requirements.add(size)
  }
}

interface SelectorUse {
  counts: Map<SizeRequirement, number>
  matches: Set<HTMLElement>
  global: boolean
  siblings: boolean
  structure: boolean
  readsStyle: boolean
}

interface Measurement {
  consumers: Set<HTMLElement>
  value?: SizePair
}

/** 实例材料在交付前登记，真实 DOM 只有保留该字段原值时才使用它。 */
export interface InlineSize {
  field: string
  value: string
  groups: Sizes
  matches: Set<HTMLElement>
}

const documents = new WeakMap<Document, SizeObservation>()

/** 静态主体和实例字段共享同一份匹配结果，最后一份来源退出才移除。 */
export function observeSelectors(document: Document, selectors: SizeSelectors, inline: InlineSize[]) {
  return {
    apply() {
      if (selectors.size || inline.length)
        getOrInsert(documents, document, () => new SizeObservation(document)).update(selectors, inline, 1)
    },
    clear() {
      documents.get(document)?.update(selectors, inline, -1)
    },
  }
}

class SizeObservation {
  private selectors = new Map<string, SelectorUse>()
  private bound = new WeakMap<HTMLElement, Set<InlineSize>>()
  private inline = new Map<string, InlineSize>()
  private consumers = new Map<HTMLElement, Targets>()
  private measurements = new Map<Element, Measurement>()
  private ownStyleChanges = new Map<Element, { before: string | null; after: string | null }[]>()
  private readsStyle = false
  private listening = false
  private mutations = new MutationObserver(records => this.updateMatches(records))
  private resize = new ResizeObserver(entries => {
    for (const { target, borderBoxSize } of entries) {
      const measurement = this.measurements.get(target)
      if (!measurement || !borderBoxSize[0]) continue
      const { inlineSize, blockSize } = borderBoxSize[0]
      const horizontal = this.document.defaultView!.getComputedStyle(target).writingMode === 'horizontal-tb'
      const width = (horizontal ? inlineSize : blockSize) / 100
      const height = (horizontal ? blockSize : inlineSize) / 100
      const value: SizePair = [width + 'px', height + 'px']
      measurement.value = value
      for (const element of measurement.consumers) {
        if (!this.inDocument(element)) continue
        const targets = this.consumers.get(element)!
        for (const [size, measured] of targets) {
          if (measured === target && size.target(element) === target)
            this.write(element, size, value)
        }
      }
    }
  })

  constructor(private document: Document) {}

  update(selectors: SizeSelectors, inline: InlineSize[], delta: 1 | -1): void {
    const dirty = new Set<HTMLElement>()
    for (const entry of inline) {
      if (delta > 0) this.inline.set(entry.value, entry)
      else {
        this.inline.delete(entry.value)
        for (const element of entry.matches) dirty.add(element)
      }
    }
    for (const [selector, sizes] of selectors) {
      const previous = this.selectors.get(selector)
      const counts = previous?.counts ?? new Map<SizeRequirement, number>()
      for (const size of sizes) {
        const count = (counts.get(size) ?? 0) + delta
        if (count) counts.set(size, count)
        else counts.delete(size)
        if (previous && (count === 0 || count === 1 && delta > 0))
          for (const element of previous.matches) dirty.add(element)
      }
      if (!counts.size) this.selectors.delete(selector)
      if (previous) continue
      const parts = [...selectorParts(selector)].map(part => part[0].toLowerCase())
      const matches = this.query(selector, this.document)
      this.selectors.set(selector, {
        counts,
        matches,
        global: parts.some(part => part === ':has' || part === ':scope'),
        siblings: parts.some(part => part === '+' || part === '~' || /^:nth-(last-)?child$/.test(part)),
        structure: parts.some(part => /^:(empty|(first|last|only|nth|nth-last)-(child|of-type))$/.test(part)),
        readsStyle: parts.some(part => /^\[\s*style\b/.test(part)),
      })
      for (const element of matches) dirty.add(element)
    }
    this.readsStyle = [...this.selectors.values()].some(use => use.readsStyle)
    this.syncListener()
    this.reconcile(dirty)
  }

  private syncListener(): void {
    const needed = this.selectors.size > 0 || this.inline.size > 0
    if (needed === this.listening) return
    this.listening = needed
    if (needed)
      this.mutations.observe(this.document, { subtree: true, childList: true, attributes: true, attributeOldValue: true })
    else {
      this.mutations.disconnect()
      this.ownStyleChanges.clear()
    }
  }

  private inDocument(element: Element): boolean {
    return element.getRootNode() === this.document
  }

  private isHTML(element: Node): element is HTMLElement {
    return element instanceof this.document.defaultView!.HTMLElement
  }

  private query(selector: string, root: ParentNode): Set<HTMLElement> {
    const elements = new Set<HTMLElement>()
    for (const element of root.querySelectorAll(selector))
      if (this.isHTML(element)) elements.add(element)
    return elements
  }

  private updateMatches(records: MutationRecord[]): void {
    const attributes = new Set<Element>()
    const tree = new Set<Element>()
    const containers = new Set<Element>()
    const dirty = new Set<HTMLElement>()
    const styleAfter = new Map<Element, string | null>()
    for (const record of records.toReversed()) {
      if (record.type === 'attributes') {
        const element = record.target as Element
        if (record.attributeName === 'style') {
          if (!this.readsStyle && !this.inline.size) continue
          const after = styleAfter.has(element) ? styleAfter.get(element) : element.getAttribute('style')
          styleAfter.set(element, record.oldValue)
          const ownChanges = this.ownStyleChanges.get(element)
          const change = ownChanges?.at(-1)
          if (change && change.before === record.oldValue && change.after === after) {
            ownChanges!.pop()
            continue
          }
          if (this.inline.size && this.isHTML(element) &&
            (this.bound.has(element) || element.matches(inlineSizeSelector))) dirty.add(element)
          if (!this.readsStyle) continue
        }
        attributes.add(element)
      } else {
        if (record.target instanceof Element) containers.add(record.target)
        for (const node of [...record.addedNodes, ...record.removedNodes])
          if (node instanceof Element) tree.add(node)
      }
    }
    this.ownStyleChanges.clear()
    if (this.inline.size) {
      for (const root of tree) {
        if (this.isHTML(root) && root.matches(inlineSizeSelector)) dirty.add(root)
        for (const child of this.query(inlineSizeSelector, root)) dirty.add(child)
      }
    }
    if (!attributes.size && !tree.size && !containers.size) return this.reconcile(dirty)
    for (const [selector, use] of this.selectors) {
      if (use.global) {
        const matches = this.query(selector, this.document)
        for (const element of use.matches) if (!matches.has(element)) dirty.add(element)
        for (const element of matches) if (!use.matches.has(element)) dirty.add(element)
        use.matches = matches
        continue
      }

      // 属性影响后代；结构和兄弟关系还需要核对同一容器内的其他子节点。
      const roots = new Set([...attributes, ...tree])
      if (use.structure || use.siblings)
        for (const container of containers) roots.add(container)
      if (use.siblings)
        for (const element of attributes) if (element.parentElement) roots.add(element.parentElement)
      for (const root of roots) {
        let parent = root.parentElement
        while (parent && !roots.has(parent)) parent = parent.parentElement
        if (parent) continue
        for (const element of use.matches) {
          if (root.contains(element)) {
            use.matches.delete(element)
            dirty.add(element)
          }
        }
        if (!this.inDocument(root)) continue
        if (this.isHTML(root) && root.matches(selector)) {
          use.matches.add(root)
          dirty.add(root)
        }
        for (const element of this.query(selector, root)) {
          use.matches.add(element)
          dirty.add(element)
        }
      }
    }
    // 移动子树时只有根会换直接父级，即使它仍命中相同的关系选择器。
    for (const root of tree)
      if (this.isHTML(root) && this.consumers.has(root)) dirty.add(root)
    this.reconcile(dirty)
  }

  private reconcile(elements: Iterable<HTMLElement>): void {
    const unused = new Set<Element>()
    for (const element of elements) {
      const previous = this.consumers.get(element)
      const current: Targets = new Map()
      const connected = this.inDocument(element)
      const sizes = new Set<SizeRequirement>()
      for (const source of this.bound.get(element) ?? []) source.matches.delete(element)
      this.bound.delete(element)
      if (connected) {
        if (this.inline.size && element.matches(inlineSizeSelector)) for (const field of element.style) {
          const source = this.inline.get(element.style.getPropertyValue(field))
          if (source?.field !== field) continue
          source.matches.add(element)
          getOrInsert(this.bound, element, () => new Set<InlineSize>()).add(source)
          for (const size of source.groups) sizes.add(size)
        }
        for (const use of this.selectors.values())
          if (use.matches.has(element)) for (const size of use.counts.keys()) sizes.add(size)
        for (const size of sizes) {
          const target = size.target(element)
          if (target) current.set(size, target)
        }
      }
      for (const [size, target] of previous ?? []) {
        if (current.get(size) === target) continue
        const measurement = this.measurements.get(target)!
        measurement.consumers.delete(element)
        if (!measurement.consumers.size) unused.add(target)
        this.write(element, size)
      }
      for (const [size, target] of current) {
        if (previous?.get(size) === target) continue
        const measurement = getOrInsert(this.measurements, target, () => {
          this.resize.observe(target, { box: 'border-box' })
          return { consumers: new Set<HTMLElement>() }
        })
        measurement.consumers.add(element)
        if (measurement.value) this.write(element, size, measurement.value)
      }
      if (current.size) this.consumers.set(element, current)
      else this.consumers.delete(element)
    }
    for (const target of unused) {
      if (this.measurements.get(target)?.consumers.size) continue
      this.resize.unobserve(target)
      this.measurements.delete(target)
    }
  }

  private write(element: HTMLElement, size: SizeRequirement, value?: SizePair): void {
    size.variables.forEach((name, index) => {
      const next = value?.[index] ?? ''
      if (element.style.getPropertyValue(name) === next) return
      const before = (this.readsStyle || this.inline.size) && this.listening && this.inDocument(element)
        ? element.getAttribute('style')
        : undefined
      if (next) element.style.setProperty(name, next)
      else element.style.removeProperty(name)
      if (before !== undefined)
        getOrInsert(this.ownStyleChanges, element, (): { before: string | null; after: string | null }[] => [])
          .push({ before, after: element.getAttribute('style') })
    })
  }
}
