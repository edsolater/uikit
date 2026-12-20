/**
 * Table 大表示例的独立验收页面。
 *
 * 使用相同规模、字段、可交互内容与持久化作用域。帧计时和可见格检查分别运行，
 * 避免为验证显示内容而进行的布局读取污染时间线。
 */
import { createState, flush, render, val, type Source } from '@/foundation'
import { Database } from '@/components/kits/Database/Database'
import type { TableStyleConfig } from '@/components/kits/Table/Table.style'
import { cssRoot } from '@/style-system'
import '@/css/uikit-root.css'
import { trackCenters, visibleTrackCenter } from './coverage'

cssRoot.mount()
/** 业务记录的稳定名称和按列键读取的值。 */
type RecordRow = Record<string, Source<string | number>> & { name: string }
/** 时序、浏览器成本和主动干扰检查各占一趟，避免观测工作混进性能结论。 */
export type MeasurementMode = 'clock' | 'trace' | 'audit'
/** 一次原生滚动从开始到浏览器发出 scrollend，时间以页面 performance 时钟计。 */
interface Motion {
  id: string
  start: number
  end?: number
}
/** 外部观察到的应用渲染或 DOM 发布，不能用生产调度器的自报状态代替。 */
interface Publication {
  time: number
  kind: 'renderer' | 'dom'
  detail: string
  motion?: string
}
/** 首列显示行身份，其余一百列为可选指标。 */
const keys = ['name', ...Array.from({ length: 100 }, (_, index) => 'metric' + (index + 1))]
/** 所有验收批次从这份确定性原始数据开始。 */
const original: RecordRow[] = Array.from({ length: 1000 }, (_, index) => ({
  ...Object.fromEntries(keys.slice(1).map((key, metric) => [key, index * 100 + metric + 1])),
  name: '记录 ' + (index + 1),
}))
/** 在计时外准备第二批业务数据；每个指标都改变，行键和组件身份继续沿用。 */
const refreshed: RecordRow[] = original.map((row, index) => ({
  ...Object.fromEntries(keys.slice(1).map((key, metric) => [key, -(index * 100 + metric + 1)])),
  name: row.name,
}))
const scope = 'table-120hz-records'
const labels = Object.fromEntries(keys.slice(1).map((key, index) => [key, (row: RecordRow) => '查看' + row.name + '的指标 ' + (index + 1)]))
const headers = Object.fromEntries(keys.map((key, index) => [key, () => index ? '指标 ' + index : '记录']))
const data = createState(original)
/** 主动干扰趟使用可变字段，验证已挂载内容的嵌套来源也服从暂停。 */
const liveValue = createState<string | number>(1)
const lateValue = createState<string | number>(2)
/** 样式来源独立改变，以发现只暂停行列创建却漏过样式发布的实现。 */
const styleConfig = createState<TableStyleConfig>({})
const selected = createState<{rowIndex: number; columnKey: string}>()
const host = document.querySelector('main')!
const frame = () => new Promise<number>(resolve => requestAnimationFrame(resolve))
let records = original
let root: HTMLElement
let dispose: () => void
/** 观察趟才读取渲染与 DOM，普通时序趟仅记录原生事件与时钟。 */
let currentMode: MeasurementMode
/** 当前动作将未知区域与停止后补齐分开验收。 */
let phaseName = ''
let movementExpected = false
let inputComplete = false
let motions: Motion[] = []
let openMotion: Motion | undefined
let publications: Publication[] = []
let observer: MutationObserver | undefined
let changesArmed = false
let changesDuringMotion = false
let lateResolvedDuringMotion = false
let negativeArmed = false
let negativePublished = false
/** 运动开始前已经发布的格子，移动期间仍须保持内容与身份，未知区的例外不适用。 */
let prepared = new Map<string, string>()

/**
 * 在独立观察趟记录实际发布；滚动区间结束后再按事件时间对账。
 */
function publication(kind: Publication['kind'], detail: string) {
  if (active && currentMode === 'audit') publications.push({ time: performance.now(), kind, detail, motion: openMotion?.id })
}

/**
 * 原生运动边界先取走已排队的记录，避免把边界前发生、边界后递送的 mutation 错归到滚动中。
 */
function recordMutations(records: MutationRecord[]) {
  for (const record of records) publication('dom', record.type + ':' + (record.attributeName ?? record.target.nodeName))
}

/**
 * 让数据、嵌套来源、异步结果与样式在同一段真实滚动中改变。
 * 定时任务在原生事件分派之后运行，不抢在 Table 的滚动处理器之前更新来源。
 */
function changeSources() {
  if (!openMotion) return
  changesDuringMotion = true
  liveValue.set(-1)
  lateValue.set(new Promise<string | number>(resolve => setTimeout(() => {
    lateResolvedDuringMotion = !!openMotion
    resolve(-2)
  }, 0)))
  records = records.map((row, index) => index ? row : { ...row, metric3: -3 })
  data.set(records)
  styleConfig.set({ $cellPadding: '12px 9px' })
}

/**
 * 原生 scroll/scrollend 是观察事实，未读取生产 Table 的暂停标记。
 */
function observeMotion() {
  if (!active || !movementExpected) return
  if (inputComplete && !openMotion && motions.length) return
  if (!openMotion) {
    recordMutations(observer?.takeRecords() ?? [])
    // 输入投递后、首个 scroll 前仍可完成静止任务；只守住实际运动开始时已经发布的内容。
    if (currentMode === 'audit') prepared = new Map([...root.querySelectorAll<HTMLElement>('[role=cell]')].map(cell => [
      (Number(cell.parentElement!.getAttribute('aria-rowindex')) - 1) + ':' + cell.getAttribute('aria-colindex'), cell.textContent ?? '',
    ]))
    openMotion = { id: phaseName + ':' + motions.length, start: performance.now() }
    motions.push(openMotion)
    performance.mark('table:motion:start:' + openMotion.id)
  }
  if (changesArmed) {
    changesArmed = false
    setTimeout(changeSources, 0)
  }
  if (negativeArmed) {
    negativeArmed = false
    setTimeout(() => {
      if (!openMotion) return
      performance.mark('table:negative:publication')
      root.querySelector('[role=cell]')!.append(document.createTextNode('负控'))
      negativePublished = true
    }, 0)
  }
}

/**
 * 两个输入回调的空隙不当作停止，只有浏览器明确结束这一段原生滚动才关闭区间。
 */
function endMotion() {
  if (!openMotion) return
  recordMutations(observer?.takeRecords() ?? [])
  openMotion.end = performance.now()
  performance.mark('table:motion:end:' + openMotion.id)
  openMotion = undefined
}

/** 限定测试等待时长；超时的条件必须进入失败报告。 */
async function until(test: () => boolean, waitingFor = '表格内容') {
  const start = performance.now()
  while (!test()) {
    if (performance.now() - start > 10000) throw Error(`等待${waitingFor}超时`)
    await frame()
  }
}

/** 定位完整数据的绝对坐标；第一个 ARIA 行是表头。 */
function cell(row: number, column: number) {
  return root.querySelector<HTMLElement>(`[data-row-key][aria-rowindex="${row + 2}"] > [role=cell][aria-colindex="${column + 1}"]`)
}

/**
 * 按可见行列逐格核对最上层单元格的身份和正文，缺格、错位或内容过期都计入 missing。
 * 没有首列表头或没有可见正文时，cells 为 0，missing 为 1，不能把空表当作补齐。
 * @returns 可见格数、缺失数和首处差异。preparedMissing 统计运动前已有而未命中原位置的格子，
 * preparedWrong 统计原位置正文变化或未准备区域命中其他格的次数。缺首列表头时省略这两项
 * @example
 * coverage().missing === 0 // 当前视口有正文，且每个可见格的位置和内容都正确
 */
function coverage() {
  const grid = root.querySelector<HTMLElement>('[role=table]')!
  const bounds = root.getBoundingClientRect()
  const origin = grid.getBoundingClientRect()
  const template = getComputedStyle(grid)
  const first = grid.querySelector<HTMLElement>('[role=columnheader][aria-colindex="1"]')
  if (!first) return { cells: 0, missing: 1, firstMissing: '缺首列表头' }
  const pinned = first.getBoundingClientRect()
  const left = bounds.left + root.clientLeft
  const top = bounds.top + root.clientTop
  const right = left + root.clientWidth
  const rows = trackCenters(template.gridTemplateRows, origin.top, Math.max(top, pinned.bottom), top + root.clientHeight)
  const columns = trackCenters(template.gridTemplateColumns, origin.left, Math.max(left, pinned.right), right)
  const pinnedCenter = visibleTrackCenter(pinned.left, pinned.right, left, right)
  if (pinnedCenter !== undefined) columns.unshift({ index: 0, center: pinnedCenter })
  let missing = 0
  let preparedMissing = 0
  let preparedWrong = 0
  let firstMissing: string | undefined
  for (const row of rows) for (const column of columns) {
    const hit = document.elementFromPoint(column.center, row.center)?.closest('[role=cell]')
    const expected = String(val(records[row.index - 1]?.[keys[column.index]]))
    const identity = row.index + ':' + (column.index + 1)
    const previous = prepared.get(identity)
    const positioned = hit?.getAttribute('aria-colindex') === String(column.index + 1) &&
      hit.parentElement?.getAttribute('aria-rowindex') === String(row.index + 1)
    if (prepared.has(identity)) {
      if (!positioned) preparedMissing++
      else if (hit!.textContent !== previous) preparedWrong++
    } else if (hit && !positioned) preparedWrong++
    if (positioned && hit.textContent === expected) continue
    missing++
    firstMissing ??= `行${row.index} 列${column.index + 1}，应为${expected}，实际${hit?.textContent ?? '缺格'}`
  }
  const cells = rows.length * columns.length
  return { cells, missing: cells ? missing : 1, firstMissing, preparedMissing, preparedWrong }
}

/** 保留大表示例的受控选格，并从完整记录读取详情。 */
async function mount(mode: MeasurementMode) {
  currentMode = mode
  if (mode === 'audit') {
    records = original.map((row, index) => index ? row : { ...row, metric1: liveValue, metric2: lateValue })
    data.set(records)
  }
  /** 仅观察趟包装用户 renderer，性能趟始终保留原始默认正文路径。 */
  const body = mode === 'audit' ? Object.fromEntries(keys.map(key => [key, (value: Source<string | number>) => {
    publication('renderer', key)
    return val(value)
  }])) : undefined
  // Windows 实体滚动条会占用空间；各批次都给表格正文 800×400 CSS px。
  const gauge = document.createElement('div')
  gauge.style.cssText = 'position:absolute;width:100px;height:100px;overflow:scroll'
  host.append(gauge)
  const scrollbarWidth = gauge.offsetWidth - gauge.clientWidth
  const scrollbarHeight = gauge.offsetHeight - gauge.clientHeight
  gauge.remove()
  host.style.width = (800 + scrollbarWidth) + 'px'
  dispose = render(() => <>
    <Database<RecordRow, string> data={data} keys={keys} rowKey={row => row.name}
                                                         tableSettings={{
                                                           $stickyHeader: true,
                                                           $stickyFirstColumn: true,
                                                           $maxHeight: (400 + scrollbarHeight) + 'px',
                                                           virtual: { key: scope },
                                                           $styleConfig: styleConfig,
                                                         }}
      selectableColumns={keys.slice(1)} cellSelection={selected}
      cellAriaLabel={labels} onCellSelect={({ rowIndex, columnKey }) => selected.set({ rowIndex, columnKey })} renderParts={{ tableHead: headers, tableCell: body }} />
    <output>{(() => {
      const selection = val(selected)
      return selection ? String(val(val(data)[selection.rowIndex][selection.columnKey])) : '尚未选择'
    })()}</output>
  </>, host)
  root = host.querySelector<HTMLElement>('.Table')!
  root.addEventListener('scroll', observeMotion, { passive: true, capture: true })
  root.addEventListener('scrollend', endMotion, { passive: true, capture: true })
  if (mode === 'audit') {
    observer = new MutationObserver(recordMutations)
    observer.observe(root, { attributes: true, characterData: true, childList: true, subtree: true })
  }
  root.tabIndex = 0
  root.focus({ preventScroll: true })
  await until(() => !!cell(0, 1))
  cell(0, 1)!.click()
  await until(() => host.querySelector('output')?.textContent === '1')
  const first = root.querySelectorAll('[role=cell]').length
  // 逐格命中检查本身会触发布局与命中测试。只有专门的观察趟等待整屏的真实覆盖。
  if (mode === 'audit') await until(() => coverage().missing === 0)
  return { first, covered: root.querySelectorAll('[role=cell]').length, width: root.clientWidth, height: root.clientHeight }
}

let raf = 0
let active = false
let times: number[] = []
let inspections: { time: number; top: number; left: number; cells: number; missing: number; firstMissing?: string; preparedMissing?: number; preparedWrong?: number; motion?: string }[] = []

/** 正常计时只记录 rAF 时钟。像素覆盖与 trace 帧标志只在各自的独立批次采集。 */
function begin({ mode, phase, movement }: { mode: MeasurementMode; phase: string; movement: boolean }) {
  observer?.takeRecords()
  phaseName = phase
  movementExpected = movement
  inputComplete = false
  motions = []
  publications = []
  openMotion = undefined
  prepared.clear()
  times = []
  inspections = []
  active = true
  performance.mark('table:begin:' + phase)
  function tick(t: number) {
    times.push(t)
    if (mode === 'audit') inspections.push({ motion: openMotion?.id,
      ...coverage(), top: root.scrollTop, left: root.scrollLeft, time: performance.now() })
    if (active) raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}

/** 交付时钟与真实位置。操作者将正常移动和平稳后闲置区分开。 */
function finish(phase: string) {
  active = false
  cancelAnimationFrame(raf)
  performance.mark('table:end:' + phase)
  const violations = publications.filter(p => p.motion !== undefined)
  return { times, inspections, motions, publications, violations, changesDuringMotion, lateResolvedDuringMotion,
    negativePublished, x: root.scrollLeft, y: root.scrollTop }
}

/**
 * 等待本次输入结束后的原生滚动终点；时序样本不以逐格命中测试拖慢运动。
 */
async function rest() {
  await frame()
  await frame()
  // 键盘默认平滑滚动的首个事件可能晚于两帧；未观察到真实运动时不能提前结束采样。
  if (active && movementExpected) await until(() => motions.length > 0, '首个原生 scroll')
  await until(() => !openMotion, '原生 scrollend')
}

/** 外部输入动作已经发完，惯性及尚未递送的首个 scroll 仍等待原生终点。 */
function endInput() { inputComplete = true }

/**
 * 停稳后逐格核对正文，返回首次补齐时观测到的坐标和页面时钟。
 */
async function settled() {
  await rest()
  let covered!: { left: number; top: number; time: number }
  await until(() => {
    if (coverage().missing !== 0) return false
    covered = { left: root.scrollLeft, top: root.scrollTop, time: performance.now() }
    return true
  })
  return covered
}

/** 下一次真实滚动同时挑战普通数据、嵌套 Source、Promise 与样式发布。 */
function armChanges() { changesArmed = true }

/** 故意在滚动中改写真实格子，验证门禁能识别发布违约。 */
function armNegative() { negativeArmed = true }

/**
 * 回到被主动更新的原点验证实际内容与样式，再恢复标准负载，避免后续刷新预期混用。
 */
async function verifyChanges() {
  await origin()
  await until(() => cell(0, 1)?.textContent === '-1' && cell(0, 2)?.textContent === '-2' && cell(0, 3)?.textContent === '-3')
  const result = {
    values: [cell(0, 1)!.textContent, cell(0, 2)!.textContent, cell(0, 3)!.textContent],
    padding: Number.parseFloat(getComputedStyle(cell(0, 1)!).paddingTop),
  }
  liveValue.set(1)
  lateValue.set(2)
  styleConfig.set({})
  records = original
  data.set(records)
  await until(() => cell(0, 1)?.textContent === '1' && coverage().missing === 0)
  return result
}

/** 原有 90×20px 路径，滚动位置由浏览器更新，滚不到目标时不伪造样本。 */
async function paced(axis: 'x' | 'y') {
  for (let i = 0; i < 90; i++) {
    await frame()
    root.scrollBy(axis === 'x' ? 20 : 0, axis === 'y' ? 20 : 0)
  }
}

/** 单次跳到当时的双轴滚动末端；禁止用第二次滚动修正测试结果。 */
function jump() { root.scrollTo(root.scrollWidth, root.scrollHeight) }

/** 后续自然高度过渡结束后，末行文字和末格值必须完整可访问。 */
async function tail() {
  await until(() => cell(999, 100)?.textContent === '100000')
  cell(999, 100)!.click()
  await until(() => host.querySelector('output')?.textContent === '100000')
  await new Promise(resolve => setTimeout(resolve, 800))
  const label = cell(999, 0)!
  const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT)
  let textBottom = 0
  while (walker.nextNode()) {
    const range = document.createRange()
    range.selectNodeContents(walker.currentNode)
    for (const rect of range.getClientRects()) textBottom = Math.max(textBottom, rect.bottom)
  }
  return { label: label.textContent, textBottom, viewportBottom: root.getBoundingClientRect().top + root.clientTop + root.clientHeight,
    remaining: root.scrollHeight - root.clientHeight - root.scrollTop,
    remainingHorizontal: root.scrollWidth - root.clientWidth - root.scrollLeft }
}

/** 同键更新后保留原节点，并验证缩短后的绝对索引、卸载后无残余节点。 */
async function refresh() {
  root.scrollTo(0, 0)
  await until(() => !!cell(0, 1))
  const before = cell(0, 1)
  before!.click()
  await until(() => host.querySelector('output')?.textContent === '1')
  records = refreshed
  data.set(records)
  flush()
  await until(() => cell(0, 1)?.textContent === '-1' && host.querySelector('output')?.textContent === '-1')
  const retained = cell(0, 1) === before
  records = records.slice(0, 800).reverse()
  data.set(records)
  flush()
  await until(() => root.querySelector('[role=table]')?.getAttribute('aria-rowcount') === '801' &&
    host.querySelector('output')?.textContent === String(records[0][keys[1]]))
  return { retained, rows: records.length }
}

/** 等停滚后的预建及回收推进，报告当前仍存活的正文格。 */
function count() { return root.querySelectorAll('[role=cell]').length }

/** 停滚后的保留上限取自真实轨道：向前最多两屏、向后最多三屏，额外允许常驻首列和两侧边界格。 */
function retainedLimit() {
  const grid = root.querySelector<HTMLElement>('[role=table]')!
  const css = getComputedStyle(grid)
  const height = root.clientHeight
  const width = root.clientWidth
  const rows = trackCenters(css.gridTemplateRows, 0, root.scrollTop - 2 * height, root.scrollTop + 3 * height)
  const columns = trackCenters(css.gridTemplateColumns, 0, root.scrollLeft - 2 * width, root.scrollLeft + 3 * width)
  return (rows.length + 2) * (columns.length + 3)
}

/** 截图批次使用正文文本自身的 Range 位置检验实际像素，边框不能冒充文字。 */
function visibleTextRects() {
  const viewport = root.getBoundingClientRect()
  const pinned = root.querySelector<HTMLElement>('[role=columnheader]')!.getBoundingClientRect()
  const result: { left: number; top: number; right: number; bottom: number }[] = []
  for (const element of root.querySelectorAll('[role=cell]')) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    if (!walker.nextNode()) continue
    const range = document.createRange()
    range.selectNodeContents(walker.currentNode)
    for (const text of range.getClientRects()) {
      if (text.left < pinned.right || text.right > viewport.right || text.top < pinned.bottom || text.bottom > viewport.bottom) continue
      result.push({ left: text.left, top: text.top, right: text.right, bottom: text.bottom })
    }
  }
  return result
}

/** 比较同一位置重复往返后的挂载量；返回起始读取位置并等待该位置的可见正文完成。 */
async function origin() {
  root.scrollTo(0, 0)
  await until(() => coverage().missing === 0 && root.scrollTop < 1 && root.scrollLeft < 1)
}

/** 从测试自己的 DOM 宿主撤下整张表，以便核对迟到任务。 */
function unmount() {
  observer?.disconnect()
  root.removeEventListener('scroll', observeMotion, true)
  root.removeEventListener('scrollend', endMotion, true)
  dispose()
  return host.childElementCount
}

/** 测试驱动只通过这一组动作观察业务行为，不访问 Table 的私有调度状态。 */
const api = { mount, begin, finish, paced, jump, tail, refresh, count, retainedLimit, visibleTextRects, unmount, frame, origin,
  rest, settled, endInput, armChanges, armNegative, verifyChanges }

/** 跨进程调用沿用实际页面接口的参数与结果类型。 */
export type FixtureAPI = typeof api

declare global {
  interface Window {
    tableTest: FixtureAPI
    releaseScrollTop: number
  }
}

Object.assign(window, { tableTest: api })
