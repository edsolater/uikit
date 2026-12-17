/**
 * 直接测量 Controller 字段引擎，不用无 Controller 的 DOM 挂载代替新访问模型。
 * 旧对象入口与新函数入口只在实验适配中区分；生产不保留双 API。
 */
import { createPropsController } from '@/components/tools/propDefinition'
import { createRoot, createState, createRenderEffect, flush, getOwner, runWithOwner, val, type State } from '@/foundation'

declare const __CONTROLLER_MODEL__: 'baseline' | 'current'
type Field = 'count' | 'readonlyValue' | 'missing'
const definition = { count: 'tracked-value', readonlyValue: 'only-through-prop', missing: 'tracked-value' } as const
type Input = { count: State<number>; readonlyValue: State<number>; missing?: number }

/** 适配明确绑定提交版和新版引擎，不从失败重试或探测生产兼容接口。 */
function instance(input: Input) {
  return createRoot(dispose => {
    const owner = getOwner()
    const engine = createPropsController<Input, typeof definition>(input, definition)
    const lookup = __CONTROLLER_MODEL__ === 'baseline'
      ? (key: Field) => (engine as unknown as { states: Record<Field, State<number | undefined>> }).states[key]
      : (key: Field) => engine.getPropStateProxy(key)
    return { lookup, core: engine.props, owner, dispose }
  })
}

function check(condition: boolean, message: string) { if (!condition) throw Error(message) }

/** 每轮计时包含真实提交；输入构造、断言和释放在各阶段区间外。 */
function trial(count: number) {
  const inputs = Array.from({ length: count }, (_, index) => {
    const source = createState(index)
    return { count: source, readonlyValue: source }
  })
  let handles: ReturnType<typeof instance>[] = []
  let firstWriteHandles: ReturnType<typeof instance>[] = []
  let views: State<number | undefined>[] = []
  const samplesMs: Record<string, number> = {}
  const sum = count * (count - 1) / 2
  const repeats = 10
  function timed(name: string, action: () => void) {
    const start = performance.now()
    action()
    flush()
    samplesMs[name] = performance.now() - start
  }
  try {
    timed('createUnread', () => { handles = inputs.map(instance) })
    timed('firstLookup', () => { views = handles.map(handle => handle.lookup('count')) })
    let last: State<number | undefined> | undefined
    timed('cachedLookup', () => { for (let pass = 0; pass < repeats; pass++) for (const handle of handles) last = handle.lookup('count') })
    check(last === views.at(-1) && handles.every((handle, index) => handle.lookup('count') === views[index]), '字段视图没有复用同一节点')
    let checksum = 0
    timed('read', () => { for (let pass = 0; pass < repeats; pass++) for (const view of views) checksum += val(view)! })
    check(checksum === sum * repeats, '读取结果错误')

    let notifications = 0
    for (const handle of handles) runWithOwner(handle.owner, () => createRenderEffect(() => val(handle.lookup('count')), () => { notifications++ }))
    flush()
    check(notifications === count, '订阅初始化未交付')
    notifications = 0
    timed('sourceUpdate', () => inputs.forEach((input, index) => input.count.set(index + 1)))
    check(notifications === count && views.every((view, index) => val(view) === index + 1), '来源更新未到达已订阅视图')
    notifications = 0
    timed('setSubscribed', () => views.forEach((view, index) => view.set(index + 2)))
    check(notifications === count && handles.every((handle, index) => handle.core.count === index + 2), '写入未提交到组件输入')
    check(inputs.every((input, index) => val(input.count) === index + (__CONTROLLER_MODEL__ === 'current' ? 2 : 1)),
      '写入结果与当前模型的来源归属不符')

    // 先读后写会隐藏推迟初始化的成本；另计创建到首次未读取写入的完整工作。
    timed('createLookupFirstSet', () => {
      for (const input of inputs) {
        const handle = instance(input)
        firstWriteHandles.push(handle)
        handle.lookup('count').set(7)
      }
    })
    check(firstWriteHandles.every(handle => handle.core.count === 7), '首次未读取写入没有生效')

    if (__CONTROLLER_MODEL__ === 'current') {
      let readonlySum = 0
      timed('readonlyLookupRead', () => { for (const handle of handles) readonlySum += val(handle.lookup('readonlyValue'))! })
      check(readonlySum === 7 * count, '只读视图未跟随共享来源的最新值')
      let missing = 0
      timed('missingLookupRead', () => { for (const handle of handles) if (val(handle.lookup('missing')) === undefined) missing++ })
      check(missing === count, '缺失字段不是undefined视图')
      let rejected = 0
      timed('rejectWrites', () => {
        for (const handle of handles) {
          try { handle.lookup('readonlyValue').set(9) } catch (error) { if (!(error instanceof TypeError)) throw error; rejected++ }
        }
      })
      check(rejected === count && inputs.every(input => val(input.count) === 7) &&
        handles.every(handle => val(handle.lookup('readonlyValue')) === 7), '禁写操作改变了共享来源或未抛错')
      timed('missingFirstSet', () => {
        for (const handle of handles) handle.lookup('missing').set(9)
      })
      check(handles.every(handle => handle.core.missing === 9), '省略字段首次写入未交付给核心')
    }
    // 首次未读写入不能切断原来源；在计时外核对后续来源仍能接回同一字段。
    inputs.forEach((input, index) => input.count.set(index + 3))
    flush()
    check(handles.every((handle, index) => val(handle.lookup('count')) === index + 3) &&
      firstWriteHandles.every((handle, index) => handle.core.count === index + 3), '指令写入后没有继续跟随原来源')
    return { model: __CONTROLLER_MODEL__, samplesMs, count, repeats, correctness: 'passed' }
  } finally {
    firstWriteHandles.forEach(handle => handle.dispose())
    handles.forEach(handle => handle.dispose())
    flush()
  }
}

/** 单独计数，不把计数 getter 的开销混进正式样本。 */
function laziness() {
  let reads = 0
  const source = createState(1)
  const input: Input = { get count() { reads++; return source }, readonlyValue: source }
  const handle = instance(input)
  try {
    const createReads = reads
    if (__CONTROLLER_MODEL__ === 'current') check(reads === 0, '未访问字段时执行了输入getter')
    const field = handle.lookup('count')
    const lookupReads = reads
    // 新模型要求 lookup 与取值分开；旧模型的提前求值只记录，不伪装成同一惰性契约。
    if (__CONTROLLER_MODEL__ === 'current') check(reads === 0, '取得字段视图就执行了输入getter')
    check(field === handle.lookup('count'), '重复取得字段没有缓存')
    check(val(field) === 1 && reads > 0, '实际读取没有消费输入')
    return { createReads, lookupReads, readsAfterValue: reads, cached: true }
  } finally { handle.dispose(); flush() }
}

/**
 * 冷首写的独立诊断：输入在 run 前建立，run 只含与正式累计阶段相同的创建／lookup／set／flush。
 * getter 计数用于识别重复消费，不把带计数的 profile 当作普通耗时。
 */
function prepareCold(count: number, mode: 'segmented' | 'interleaved' = 'segmented') {
  let reads = 0
  let runReads = 0
  const sources = Array.from({ length: count }, (_, index) => createState(index + 1))
  const readsPerInput = Array<number>(count).fill(0)
  const inputs: Input[] = sources.map((source, index) => mode === 'interleaved'
    ? { count: source, readonlyValue: source }
    : { get count() { reads++; readsPerInput[index]++; return source }, readonlyValue: source })
  // 交错试验只对齐操作顺序。两版都从 i+1 开始，不带主试验已有的订阅者。
  if (mode === 'interleaved') sources.forEach(source => val(source))
  let handles: ReturnType<typeof instance>[] = []
  let views: State<number | undefined>[] = []
  return {
    run() {
      const started = performance.now()
      if (mode === 'interleaved') {
        for (const input of inputs) {
          const handle = instance(input)
          handles.push(handle)
          handle.lookup('count').set(7)
        }
        flush()
        return { createMs: 0, lookupMs: 0, firstSetMs: 0, totalMs: performance.now() - started, createReads: 0, lookupReads: 0 }
      }
      handles = inputs.map(instance)
      const created = performance.now()
      const createReads = reads
      views = handles.map(handle => handle.lookup('count'))
      const lookedUp = performance.now()
      const lookupReads = reads
      views.forEach(view => view.set(7))
      flush()
      const committed = performance.now()
      runReads = reads
      return { createMs: created - started, lookupMs: lookedUp - created,
        firstSetMs: committed - lookedUp, totalMs: committed - started, createReads, lookupReads }
    },
    verify() {
      // 先核对计时内的 getter 次数，后面验证核心值会产生独立的消费读取。
      if (mode === 'segmented') check(readsPerInput.every(reads => reads === 1), '冷首写每个输入getter必须恰好消费一次')
      check(handles.length === count && handles.every(handle => handle.core.count === 7), '诊断冷首写没有完成')
      check(sources.every((source, index) => val(source) === (__CONTROLLER_MODEL__ === 'current' ? 7 : index + 1)),
        '冷首写结果与当前模型的来源归属不符')
      sources.forEach((source, index) => source.set(index + 3))
      flush()
      check(handles.every((handle, index) => handle.core.count === index + 3), '诊断首写后没有跟随来源')
      return { model: __CONTROLLER_MODEL__, instances: count, inputGetterReadsDuringRun: runReads }
    },
    close() { handles.forEach(handle => handle.dispose()); flush() },
  }
}

const api = { trial, laziness, prepareCold }
export type ControllerBenchmark = typeof api
declare global { interface Window { controllerBenchmark: ControllerBenchmark; controllerVersions: Record<'baseline' | 'current', ControllerBenchmark>; controllerCold: ReturnType<typeof prepareCold> } }
Object.assign(window, { controllerBenchmark: api })
