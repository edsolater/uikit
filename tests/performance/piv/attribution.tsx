/**
 * 用相同 DOM 与选定更新序列区分框架、State 读取、Dode 消费和 Piv 管理的成本。
 * 低层对照只实现此处的序列，不声称覆盖 Piv 的完整声明与 Plugin 契约。
 */
import { createSignal } from 'solid-js'
import { createComponent, createState, flush, onCleanup, render, val } from '@/foundation'
import { Dode } from '@/components/Piv/Dode'
import { Piv } from '@/components/Piv/Piv'
import { cssRoot } from '@/style-system'
import '@/css/uikit-root.css'

cssRoot.mount()
export type AttributionLayer = 'native' | 'solid-signal' | 'solid-state' | 'dode' | 'piv'
export type AttributionScenario = 'empty' | 'static' | 'dynamic' | 'layered'
export type AttributionPhase = 'mount' | 'title' | 'text' | 'color' | 'clear' | 'dispose'

/** 失败直接拒绝本轮，而不是留下看似很快的未完成操作。 */
function check(condition: boolean, message: string) { if (!condition) throw Error(message) }

/**
 * 来源创建、数据和宿主准备在计时外。每次 run 只做指定阶段与 flush，verify 独立调用。
 * 由此可把 CPU profiler 严格限制在某阶段，排除 DOM 断言、布局和其它阶段。
 */
function prepare(layer: AttributionLayer, scenario: AttributionScenario, count: number) {
  const host = document.body.appendChild(document.createElement('main'))
  const indices = Array.from({ length: count }, (_, index) => index)
  const input = { title: '标题', text: '内容', color: 'rgb(34, 51, 68)' }
  const states = { title: createState<string | undefined>(input.title), text: createState<string | undefined>(input.text), color: createState<string | undefined>(input.color) }
  const [signalTitle, setTitle] = createSignal<string | undefined>(input.title)
  const [signalText, setText] = createSignal<string | undefined>(input.text)
  const [signalColor, setColor] = createSignal<string | undefined>(input.color)
  const signals = { title: signalTitle, text: signalText, color: signalColor }
  const setters = { title: setTitle, text: setText, color: setColor }
  const dynamic = scenario === 'dynamic' || scenario === 'layered'
  const layered = scenario === 'layered'
  const expected = { title: input.title as string | undefined, text: input.text as string | undefined, color: input.color as string | undefined }
  let nodes: HTMLElement[] = []
  let dispose = () => host.replaceChildren()
  let disposed = false

  /** 原生 signal 与 State 走同一个 JSX 模板，仅输入读取不同。 */
  const read = (field: keyof typeof states) => layer === 'solid-signal' ? signals[field]() : val(states[field])
  const titleValue = (index: number) => {
    const value = read('title')
    return value === undefined ? (layered ? '底层标题 ' + index : undefined) : value + ' ' + index
  }
  const textValue = (index: number) => { const value = read('text'); return value === undefined ? undefined : value + ' ' + index }
  const colorValue = () => read('color') ?? (layered ? 'rgb(17, 34, 51)' : undefined)

  /** 低层对照也归还已接管字段，避免只比较直接移除与完整清理的不同工作。 */
  function releaseFields(node: HTMLElement) {
    for (const field of ['id', 'title', 'data-index', 'aria-label']) node.removeAttribute(field)
    node.classList.remove('sample')
    node.style.removeProperty('color')
    node.style.removeProperty('padding')
    node.replaceChildren()
  }

  function directNode(index: number) {
    if (scenario === 'empty') return <div />
    let node!: HTMLDivElement
    const element = dynamic
      ? <div ref={element => { node = element }} id={'item-' + index} class="sample" data-index={index} aria-label={'项目 ' + index}
        title={titleValue(index)} style={{ color: colorValue(), padding: '2px' }}>{textValue(index)}</div>
      : <div ref={element => { node = element }} id={'item-' + index} class="sample" data-index={index} aria-label={'项目 ' + index}
        title={'标题 ' + index} style={{ color: input.color, padding: '2px' }}>{'内容 ' + index}</div>
    onCleanup(() => releaseFields(node))
    return element
  }

  /** Dode/Piv 接收同一份底层字段声明，Piv 没有另加 label、shadowProps 或 Plugin。 */
  function declaredNode(index: number) {
    const Component = layer === 'dode' ? Dode : Piv
    if (scenario === 'empty') return <Component />
    // 静态臂直接传数据字段；不让共用 JSX 工厂先制造动态 getter 或无用声明对象。
    if (scenario === 'static') return createComponent(Component, {
      id: 'item-' + index, class: 'sample',
      htmlProps: { 'data-index': String(index), 'aria-label': '项目 ' + index, 'attr:title': '标题 ' + index },
      style: { color: input.color, padding: '2px' }, children: '内容 ' + index,
    })
    const attributes = {
      'data-index': String(index), 'aria-label': '项目 ' + index,
      get 'attr:title'() { const value = read('title'); return value === undefined ? undefined : value + ' ' + index },
    }
    const appearance = { get color() { return read('color') } }
    return <Component id={'item-' + index} class="sample"
      htmlProps={layered ? [{ 'attr:title': '底层标题 ' + index }, attributes] : attributes}
      style={layered ? [{ color: 'rgb(17, 34, 51)', padding: '2px' }, appearance] : { get color() { return read('color') }, padding: '2px' }}>
      {textValue(index)}
    </Component>
  }

  function nativeMount() {
    for (const index of indices) {
      const node = document.createElement('div')
      if (scenario !== 'empty') {
        node.id = 'item-' + index
        node.className = 'sample'
        node.setAttribute('data-index', String(index))
        node.setAttribute('aria-label', '项目 ' + index)
        node.setAttribute('title', input.title + ' ' + index)
        node.style.color = input.color
        node.style.padding = '2px'
        node.textContent = input.text + ' ' + index
      }
      host.append(node)
    }
    dispose = () => {
      if (scenario !== 'empty') nodes.forEach(releaseFields)
      host.replaceChildren()
    }
  }

  function update(field: keyof typeof states, value: string | undefined) {
    expected[field] = value
    if (layer === 'native') nodes.forEach((node, index) => {
      if (field === 'text') node.textContent = value === undefined ? '' : value + ' ' + index
      if (field === 'title') {
        const title = value === undefined ? (layered ? '底层标题 ' + index : undefined) : value + ' ' + index
        if (title === undefined) node.removeAttribute('title')
        else node.setAttribute('title', title)
      }
      if (field === 'color') node.style.color = value ?? (layered ? 'rgb(17, 34, 51)' : '')
    })
    else if (layer === 'solid-signal') setters[field](value)
    else states[field].set(value)
  }

  function run(phase: AttributionPhase) {
    const start = performance.now()
    switch (phase) {
      case 'mount':
        if (layer === 'native') nativeMount()
        else dispose = render(() => indices.map(layer.startsWith('solid') ? directNode : declaredNode), host)
        break
      case 'title': update('title', '更新标题'); break
      case 'text': update('text', '更新内容'); break
      case 'color': update('color', 'rgb(68, 85, 102)'); break
      case 'clear': update('title', undefined); update('text', undefined); update('color', undefined); break
      case 'dispose': dispose(); disposed = true; break
    }
    flush()
    return performance.now() - start
  }

  function verify(phase: AttributionPhase) {
    if (phase === 'mount') nodes = [...host.children] as HTMLElement[]
    if (phase === 'dispose') {
      check(!host.childNodes.length && nodes.every(node => !node.isConnected), '释放后仍连接节点')
      if (scenario !== 'empty') check(nodes.every(node => !node.id && !node.classList.contains('sample') &&
        !node.hasAttribute('title') && !node.hasAttribute('data-index') && !node.hasAttribute('aria-label') &&
        !node.style.color && !node.style.padding && !node.textContent), '释放后接管字段未归还')
      const previous = nodes.map(node => node.outerHTML)
      // 原生晚更新不再调用命令式写入；响应式变体则实际更新来源，核对清理后的订阅。
      if (layer !== 'native') {
        update('title', '迟到标题'); update('text', '迟到内容'); update('color', 'red'); flush()
        check(nodes.every((node, index) => node.outerHTML === previous[index]), '释放后的来源改写旧节点')
      }
      return
    }
    check(nodes.length === count && nodes.every((node, index) => node.isConnected && node.tagName === 'DIV' && host.children[index] === node), '节点数量、身份或连接错误')
    if (scenario === 'empty') return
    check(nodes.every((node, index) => node.id === 'item-' + index && node.classList.contains('sample') &&
      node.dataset.index === String(index) && node.getAttribute('aria-label') === '项目 ' + index &&
      node.getAttribute('title') === (expected.title === undefined ? (layered ? '底层标题 ' + index : null) : expected.title + ' ' + index) &&
      node.textContent === (expected.text === undefined ? '' : expected.text + ' ' + index) &&
      node.style.color === (expected.color ?? (layered ? 'rgb(17, 34, 51)' : '')) && node.style.padding === '2px'), '字段值未完成或静态字段被破坏')
  }

  return { run, verify, close() { if (!disposed) { dispose(); flush() } host.remove() } }
}

const api = { prepare }
export type PivAttribution = typeof api
declare global { interface Window { pivAttribution: PivAttribution; attributionSession: ReturnType<typeof prepare> } }
Object.assign(window, { pivAttribution: api })
