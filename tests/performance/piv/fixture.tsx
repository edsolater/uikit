/**
 * Piv 与同等可见 DOM 工作的浏览器采样页面。
 *
 * 将挂载、属性更新、样式更新、清除和释放分别计时，并在计时外核对真实 DOM。
 *
 * 原生 DOM 是相同结果的直接操作下限，差距包含框架与 Piv，不能换算为 FPS。
 */
import { Piv } from '@/index'
import { createState, flush, render, val } from '@/foundation'
import { cssRoot } from '@/style-system'
import '@/css/uikit-root.css'

cssRoot.mount()

/** 只比较公开 Piv 与原生 DOM，不调用内部声明解析器充当完整组件。 */
export type Variant = 'piv' | 'native'
/** 裸挂载与真实声明分别采样，避免空节点结果代表属性处理成本。 */
export type Scenario = 'bare' | 'declared'

/** 行为校验独立于计时，失败时立即拒绝本轮数据。 */
function check(ok: boolean, message: string) {
  if (!ok) throw Error(message)
}

/**
 * 一轮完整操作保持同一批真实节点。每个计时区间包含显式 flush，DOM 与布局核对在外。
 */
async function trial(variant: Variant, scenario: Scenario, count: number, isolation = false) {
  const host = document.body.appendChild(document.createElement('main'))
  const content = createState<string | undefined>('内容')
  const title = createState<string | undefined>('标题')
  const color = createState<string | undefined>('rgb(34, 51, 68)')
  const indices = Array.from({ length: count }, (_, index) => index)
  const samples: Record<string, number> = {}
  let labelReads = 0
  let disposed = false
  let dispose = () => host.replaceChildren()

  /** 计时只包住真实工作，断言与布局读取不混进运行时间。 */
  function timed(name: string, operation: () => void) {
    const start = performance.now()
    operation()
    flush()
    samples[name] = performance.now() - start
  }

  /** 每份声明对象保持稳定，让 title 更新只消费自己的值。 */
  function pivNode(index: number) {
    const attributes = {
      'data-index': String(index),
      'aria-label': '项目 ' + index,
      get 'attr:title'() { const value = val(title); return value === undefined ? undefined : value + ' ' + index },
    }
    if (isolation) Object.defineProperty(attributes, 'aria-label', {
      enumerable: true,
      get() { labelReads++; return '项目 ' + index },
    })
    const appearance = { get color() { return val(color) } }
    return <Piv id={'item-' + index} class="sample" style={[{ color: 'rgb(17, 34, 51)', padding: '2px' }, appearance]}
      htmlProps={[{ 'attr:title': '底层标题 ' + index }, attributes]}>
      {val(content) === undefined ? undefined : val(content) + ' ' + index}
    </Piv>
  }

  try {
    timed('mount', () => {
      if (variant === 'piv') dispose = render(() => indices.map(index => scenario === 'bare' ? <Piv /> : pivNode(index)), host)
      else for (const index of indices) {
        const node = document.createElement('div')
        if (scenario === 'declared') {
          node.id = 'item-' + index
          node.className = 'sample'
          node.setAttribute('data-index', String(index))
          node.setAttribute('aria-label', '项目 ' + index)
          node.title = '标题 ' + index
          node.style.color = 'rgb(34, 51, 68)'
          node.style.padding = '2px'
          node.textContent = '内容 ' + index
        }
        host.append(node)
      }
    })
    const nodes = [...host.children] as HTMLElement[]
    check(nodes.length === count && nodes.every(node => node.isConnected && node.tagName === 'DIV'), '挂载数量、标签或连接状态错误')
    const all = (test: (node: HTMLElement, index: number) => boolean) => nodes.every((node, index) =>
      host.children[index] === node && test(node, index))

    if (scenario === 'declared') {
      check(all((node, index) => node.id === 'item-' + index && node.classList.contains('sample') &&
        node.dataset.index === String(index) && node.getAttribute('aria-label') === '项目 ' + index &&
        node.title === '标题 ' + index && node.textContent === '内容 ' + index &&
        node.style.color === 'rgb(34, 51, 68)' && node.style.padding === '2px'), '声明挂载未完成')
      const previousReads = labelReads
      timed('attributes', () => {
        if (variant === 'piv') { content.set('更新内容'); title.set('更新标题') }
        else nodes.forEach((node, index) => { node.textContent = '更新内容 ' + index; node.title = '更新标题 ' + index })
      })
      check(all((node, index) => node.title === '更新标题 ' + index && node.textContent === '更新内容 ' + index), '文本或属性更新未完成，或节点被重建')
      if (isolation) check(labelReads === previousReads, '更新 title 重新计算了无关 aria-label')
      timed('style', () => {
        if (variant === 'piv') color.set('rgb(68, 85, 102)')
        else nodes.forEach(node => { node.style.color = 'rgb(68, 85, 102)' })
      })
      check(all(node => node.style.color === 'rgb(68, 85, 102)' && node.style.padding === '2px'), '样式更新未完成')
      timed('clear', () => {
        if (variant === 'piv') { content.set(undefined); title.set(undefined); color.set(undefined) }
        else nodes.forEach((node, index) => { node.textContent = ''; node.title = '底层标题 ' + index; node.style.color = 'rgb(17, 34, 51)' })
      })
      check(all((node, index) => node.textContent === '' && node.title === '底层标题 ' + index &&
        node.style.color === 'rgb(17, 34, 51)' && node.style.padding === '2px' &&
        node.id === 'item-' + index && node.classList.contains('sample') &&
        node.dataset.index === String(index) && node.getAttribute('aria-label') === '项目 ' + index), '清除未恢复底层声明或改变固定声明')
    }
    const layoutStart = performance.now()
    const height = host.getBoundingClientRect().height
    const layoutMs = performance.now() - layoutStart
    timed('dispose', dispose)
    disposed = true
    check(host.childNodes.length === 0 && nodes.every(node => !node.isConnected), '卸载后仍留有节点')
    const snapshots = nodes.map(node => node.outerHTML)
    await Promise.resolve().then(() => { content.set('迟到内容'); title.set('迟到标题'); color.set('red') })
    flush()
    check(nodes.every((node, index) => node.outerHTML === snapshots[index]), '卸载后的来源仍改写旧节点')
    return { samples, layout: { ms: layoutMs, height }, count, labelReads, correctness: 'passed' }
  } finally {
    if (!disposed) dispose()
    flush()
    host.remove()
  }
}

/** 性能驱动只调用业务操作，不读 Piv 的私有字段。 */
const api = { trial, isolation: () => trial('piv', 'declared', 1, true) }
export type PivBenchmark = typeof api
declare global { interface Window { pivBenchmark: PivBenchmark } }
Object.assign(window, { pivBenchmark: api })
