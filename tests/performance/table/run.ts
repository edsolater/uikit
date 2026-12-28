/**
 * Table 原生滚动与可中断渲染的生产浏览器验收。
 *
 * 分开观察合成呈现、renderer 调用及 DOM 发布。
 *
 * 让滚动暂停边界和停滚补齐分别成为可失败的验收，静止任务仅记录耗时。
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { build, preview, type PreviewServer } from 'vite'
import solid from '@solidjs/vite-plugin'
import { chromium, type Browser, type CDPSession, type Page } from 'playwright'
import { distribution, inspectTrace, isAtLeast120Hz, type TraceEvent } from './trace'
import { readDisplayConfiguration, type DisplayConfiguration } from './display'
import type { FixtureAPI, MeasurementMode } from './fixture'
import { capturePerformanceIdentity, writePerformanceReport } from '../report'

/** 失败保留观察值，避免缺环境掩盖实际行为错误。 */
interface Failure { name: string; actual: unknown }
/** 页面动作的独立观察结果。 */
type Sample = ReturnType<FixtureAPI['finish']>
/** rAF 仅作时钟诊断，真实呈现由同次 trace 判断。 */
interface Phase {
  name: string
  moving: boolean
  nativeInput: boolean
  before: [number, number]
  after: [number, number]
  intervals: number[]
  sample: Sample
  /** 观察趟最终一次原生停滚到首次观察到整屏正文完整的毫秒数。 */
  coverageAfterScrollEndMs?: number
}
/** 冷暖组持有各自缓存、动作和时间线。 */
interface Trial {
  mode: MeasurementMode
  cache: 'cold' | 'warm'
  history: Array<{ key: unknown; count: number }>
  phases: Phase[]
  clock?: ReturnType<typeof distribution>
  mount?: Awaited<ReturnType<FixtureAPI['mount']>>
  trace?: ReturnType<typeof inspectTrace>
  fling?: { release: number; after: number }
  tail?: Awaited<ReturnType<FixtureAPI['tail']>>
  paint?: { rectangles: number; absent: unknown[] }
  retained?: number
  expectedCacheKeys?: string[]
}
/** 每次命令的全部结果持续归档。 */
interface Report {
  present: boolean
  control: boolean
  failures: Failure[]
  trials: Trial[]
  displayConfiguration?: DisplayConfiguration
  browser?: string
  browserRevision?: string
  sources?: Record<string, string>
  runtime?: string
}

/** 本次构建及原始证据各自独立，历史结果不覆盖。 */
const fixture = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(fixture, '../../..')
const destination = path.join(repo, 'agents/run/table-120hz', new Date().toISOString().replaceAll(':', '-'))
const app = path.join(destination, 'production')
const present = process.argv.includes('--present')
const control = process.argv.includes('--negative-control')
const failures: Failure[] = []
const report: Report = { present, control, failures, trials: [] }
/** 与本次构建同一时刻取得的有限源码身份。 */
const identity = capturePerformanceIdentity(['src/components/kits/Table/Component.tsx',
  'src/components/kits/Table/work-scheduler.ts', 'tests/performance/table/run.ts',
  'tests/performance/table/trace.ts', 'tests/performance/table/display.ts', 'tests/performance/table/fixture.tsx'])

/**
 * 构建前记录源码及测试工具内容，后续编辑不改变本次独立生产产物。
 */
async function freezeSources() {
  const files = ['package.json']
  for (const root of ['src', 'tests/performance/table']) {
    for (const entry of await fs.readdir(path.join(repo, root), { recursive: true, withFileTypes: true })) {
      if (entry.isFile() && /\.(?:ts|tsx|css|json|html|md)$/.test(entry.name)) {
        files.push(path.relative(repo, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
      }
    }
  }
  const entries: Array<[string, string]> = []
  for (const file of files.sort()) entries.push([file, createHash('sha256').update(await fs.readFile(path.join(repo, file))).digest('hex')])
  report.sources = Object.fromEntries(entries)
  report.runtime = process.versions.bun
  expect(typeof report.runtime === 'string', 'Bun脚本运行时', process.execPath)
  await fs.writeFile(path.join(destination, 'inputs.json'), JSON.stringify(report.sources, null, 2))
}

/** 记录失败后继续收集本次独立证据。 */
function expect(ok: boolean, name: string, actual: unknown) {
  if (!ok) failures.push({ name, actual })
}

/** 真实输入节奏需要让出事件循环，不能用微任务模拟等待。 */
function delay(milliseconds: number) {
  return new Promise<void>(resolve => setTimeout(resolve, milliseconds))
}

/** 原生鼠标滚动保留浏览器调度；惯性另由真实触摸序列检验。 */
async function gesture(cdp: CDPSession, x: number, y: number) {
  await cdp.send('Input.synthesizeScrollGesture', {
    x: 470, y: 220, xDistance: x, yDistance: y,
    speed: 1600, gestureSourceType: 'mouse', preventFling: true,
  })
}

/** 抬指时读取真实位置，之后交给原生 scrollend 判断惯性结束。 */
async function fling(cdp: CDPSession, page: Page) {
  await page.evaluate(() => document.addEventListener('touchend', () => {
    window.releaseScrollTop = document.querySelector<HTMLElement>('.Table')!.scrollTop
  }, { once: true, passive: true, capture: true }))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 470, y: 320 }] })
  for (let index = 1; index <= 9; index++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 470, y: 320 - 23 * index }] })
    if (index < 9) await delay(9)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  return page.evaluate(() => window.releaseScrollTop)
}

/** 末端实图必须有文字墨迹，DOM 节点存在不能代替绘制证据。 */
async function verifyPaint(page: Page, file: string) {
  const rectangles = await page.evaluate(() => window.tableTest.visibleTextRects())
  const png = await page.screenshot({ path: file })
  return page.evaluate(async ({ rectangles, png }) => {
    const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob())
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(bitmap, 0, 0)
    const absent = rectangles.filter(rect => {
      const pixels = ctx.getImageData(Math.floor(rect.left), Math.floor(rect.top),
        Math.max(1, Math.ceil(rect.right - rect.left)), Math.max(1, Math.ceil(rect.bottom - rect.top))).data
      for (let index = 0; index < pixels.length; index += 4) {
        if (Math.max(pixels[index], pixels[index + 1], pixels[index + 2]) < 140) return false
      }
      return true
    })
    bitmap.close()
    return { rectangles: rectangles.length, absent }
  }, { rectangles, png: png.toString('base64') })
}

/** 原始 trace 先归档，再交纯分析器判定，不信任生产暂停标记。 */
async function stopTrace(cdp: CDPSession, file: string) {
  const done = new Promise<{ stream?: string }>(resolve => cdp.once('Tracing.tracingComplete', resolve))
  await cdp.send('Tracing.end')
  const { stream } = await done
  if (!stream) throw Error('浏览器未交付 trace 数据流')
  const chunks: Buffer[] = []
  while (true) {
    const part = await cdp.send('IO.read', { handle: stream })
    chunks.push(Buffer.from(part.data, part.base64Encoded ? 'base64' : 'utf8'))
    if (part.eof) break
  }
  await cdp.send('IO.close', { handle: stream })
  const bytes = Buffer.concat(chunks)
  await fs.writeFile(file, gzipSync(bytes))
  return inspectTrace((JSON.parse(bytes.toString()) as { traceEvents: TraceEvent[] }).traceEvents)
}

/** 暖组先证明同一作用域已有行列尺寸历史，不能只以页面重载代替。 */
async function history(page: Page) {
  return page.evaluate(async () => {
    const name = 'uikit-element-size-memory'
    if (!(await indexedDB.databases()).some(db => db.name === name)) return []
    const connection = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const store = connection.transaction('sizes').objectStore('sizes')
    const result = await new Promise<Array<{ key: IDBValidKey; count: number }>>((resolve, reject) => {
      const found: Array<{ key: IDBValidKey; count: number }> = []
      const request = store.openCursor()
      request.onsuccess = () => {
        const cursor = request.result
        if (!cursor) return resolve(found)
        if (JSON.stringify(cursor.key).includes('table-120hz-records')) {
          found.push({ key: cursor.key, count: Object.keys(cursor.value).length })
        }
        cursor.continue()
      }
      request.onerror = () => reject(request.error)
    })
    connection.close()
    return result
  })
}

/** 三趟分开低扰动时序、合成呈现与主动干扰，性能趟保留默认正文路径。 */
async function exercise(browser: Browser, url: string, mode: MeasurementMode) {
  const context = await browser.newContext({ viewport: { width: 1024, height: 720 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  report.browserRevision ??= (await cdp.send('Browser.getVersion')).revision
  page.on('pageerror', error => expect(false, '页面执行异常', String(error)))

  /** 仅跨进程分派需要一次类型边界，动作参数与结果沿用真实页面接口。 */
  async function call<Key extends keyof FixtureAPI>(method: Key, ...args: Parameters<FixtureAPI[Key]>):
    Promise<Awaited<ReturnType<FixtureAPI[Key]>>> {
    const input: [Key, Parameters<FixtureAPI[Key]>] = [method, args]
    return await page.evaluate(([name, values]) => Reflect.apply(window.tableTest[name], undefined, values), input)
  }

  const prefix = (label: string) => mode + '/' + label
  /** 冷组在更改样式前实际写入的历史键，暖组必须能找到同一作用域，而非只检查总条数。 */
  let expectedCacheKeys: string[] = []
  try {
    for (const cache of ['cold', 'warm'] satisfies Array<Trial['cache']>) {
      await page.goto(url)
      await page.waitForFunction(() => !!window.tableTest)
      const stored = await history(page)
      const trial: Trial = { mode, cache, history: stored, phases: [], expectedCacheKeys }
      report.trials.push(trial)
      expect(cache === 'cold' ? stored.length === 0 : expectedCacheKeys.length >= 2 && expectedCacheKeys.every(key =>
        stored.some(item => JSON.stringify(item.key) === key && item.count > 0)),
        prefix(cache + '/缓存'), stored)
      await delay(200)
      const intervals = await page.evaluate(async () => {
        const times: number[] = []
        for (let index = 0; index < 40; index++) times.push(await new Promise<number>(requestAnimationFrame))
        return times.slice(1).map((time, index) => time - times[index])
      })
      trial.clock = distribution(intervals)
      // 回调时钟只作诊断。120Hz 由显示模式和运动区间的实际合成报告共同证明。
      if (mode === 'trace') {
        await cdp.send('Tracing.start', {
          categories: 'cc,toplevel,devtools.timeline,blink.user_timing,disabled-by-default-devtools.timeline.frame',
          transferMode: 'ReturnAsStream',
        })
      }
      for (let index = 0; index < 5; index++) await call('frame')
      await page.evaluate(() => performance.mark('table:begin:首屏挂载'))
      trial.mount = await call('mount', mode)
      await page.evaluate(() => performance.mark('table:end:首屏挂载'))
      expect(trial.mount.width === 800 && trial.mount.height === 400, prefix(cache + '/固定正文视口'), trial.mount)
      await call('settled')

      /** 运动只验暂停与呈现，目标正文在停稳后才要求完整。 */
      async function phase(name: string, action: () => Promise<unknown>, movement?: (x: number, y: number) => boolean,
        nativeInput = true) {
        const before = await page.locator('.Table').evaluate(element => {
          const position: [number, number] = [element.scrollLeft, element.scrollTop]
          return position
        })
        await call('begin', { mode, phase: name, movement: !!movement })
        await action()
        await call('endInput')
        await call('rest')
        const sample = await call('finish', name)
        const frameIntervals = sample.times.slice(1).map((time, index) => time - sample.times[index])
        const phaseResult: Phase = { name, moving: !!movement, nativeInput, before, after: [sample.x, sample.y],
          intervals: frameIntervals, sample }
        trial.phases.push(phaseResult)
        expect(frameIntervals.length > 0 && (mode !== 'audit' || sample.inspections.length > 0),
          prefix(cache + '/' + name + '/完整动作采样'), frameIntervals.length)
        if (movement) {
          expect(movement(sample.x - before[0], sample.y - before[1]), prefix(cache + '/' + name + '/实际位移'), sample)
          expect(sample.motions.length > 0 && sample.motions.every(motion => motion.end !== undefined),
            prefix(cache + '/' + name + '/原生运动区间'), sample.motions)
          if (mode === 'audit') {
            expect(sample.violations.length === 0, prefix(cache + '/' + name + '/滚动期间暂停渲染与发布'), sample.violations)
            const damaged = sample.inspections.filter(value => value.motion !== undefined &&
              ((value.preparedMissing ?? 0) > 0 || (value.preparedWrong ?? 0) > 0))
            expect(damaged.length === 0, prefix(cache + '/' + name + '/已准备内容保持正确'), damaged)
          }
        }
        const settled = await call('settled')
        const scrollEnd = sample.motions.at(-1)?.end
        if (mode === 'audit' && scrollEnd !== undefined) {
          const covered = sample.inspections.find(inspection => inspection.time >= scrollEnd && inspection.motion === undefined &&
            inspection.left === sample.x && inspection.top === sample.y && inspection.missing === 0)
          if (covered) phaseResult.coverageAfterScrollEndMs = covered.time - scrollEnd
          else if (settled.left === sample.x && settled.top === sample.y) {
            phaseResult.coverageAfterScrollEndMs = settled.time - scrollEnd
          }
        }
        return sample
      }

      await phase('纵向步进', () => call('paced', 'y'), (_, y) => y > 1000, false)
      await phase('横向步进', () => call('paced', 'x'), x => x > 1000, false)
      await phase('鼠标纵向', () => gesture(cdp, 0, -620), (_, y) => y > 100)
      await phase('鼠标横向', () => gesture(cdp, -540, 0), x => x > 100)
      await phase('反向纵向', () => gesture(cdp, 0, 620), (_, y) => y < -100)
      await phase('反向横向', () => gesture(cdp, 540, 0), x => x < -100)
      let release = 0
      await phase('触控惯性', async () => {
        await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 })
        release = await fling(cdp, page)
      }, (_, y) => y > 100)
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false })
      const afterFling = await page.locator('.Table').evaluate(element => element.scrollTop)
      trial.fling = { release, after: afterFling }
      expect(afterFling > release, prefix(cache + '/抬指后仍有位移'), trial.fling)
      await page.locator('.Table').focus()
      await phase('键盘翻页', () => page.keyboard.press('PageDown'), (_, y) => y > 50)
      await phase('原生滚动条', async () => {
        const bounds = (await page.locator('.Table').boundingBox())!
        await page.mouse.click(bounds.x + bounds.width - 3, bounds.y + bounds.height * 0.85)
      }, (_, y) => y > 50)

      if (cache === 'cold') {
        const measured = await history(page)
        expectedCacheKeys = measured.filter(item => item.count > 0).map(item => JSON.stringify(item.key))
        expect(expectedCacheKeys.length >= 2, prefix(cache + '/已建立当前尺寸历史'), measured)
      }

      if (mode === 'audit') {
        await call('origin')
        await call('armChanges')
        const challenge = await phase('滚动中来源更新', () => gesture(cdp, 0, -620), (_, y) => y > 100)
        expect(challenge.changesDuringMotion && challenge.lateResolvedDuringMotion,
          prefix(cache + '/来源与异步结果确在运动中到达'), challenge)
        const changed = await call('verifyChanges')
        expect(changed.values.join(',') === '-1,-2,-3' && changed.padding === 12,
          prefix(cache + '/停滚后来源与样式真实更新'), changed)
        if (control) {
          await call('origin')
          await call('armNegative')
          const negative = await phase('滚动发布负控', () => gesture(cdp, 0, -620), (_, y) => y > 100)
          expect(negative.negativePublished && negative.violations.some(value => value.kind === 'dom'),
            prefix(cache + '/负控必须实际识别DOM发布'), negative)
        }
      }

      await phase('双轴跳末端', () => call('jump'), x => x > 100)
      trial.tail = await call('tail')
      expect(trial.tail.label === '记录 1000' && trial.tail.textBottom <= trial.tail.viewportBottom + 0.5 &&
        trial.tail.remaining <= 1 && trial.tail.remainingHorizontal <= 1, prefix(cache + '/停滚后末行全文'), trial.tail)
      if (mode === 'audit') {
        trial.paint = await verifyPaint(page, path.join(destination, cache + '-tail.png'))
        expect(trial.paint.rectangles > 0 && trial.paint.absent.length === 0, prefix(cache + '/正文实际绘制'), trial.paint)
      }
      await phase('数据更新与缩短', async () => {
        const refreshed = await call('refresh')
        expect(refreshed.retained && refreshed.rows === 800, prefix(cache + '/同键内容与行数'), refreshed)
      })
      await phase('停滚后回收', () => delay(1000))
      trial.retained = await call('count')
      const limit = await call('retainedLimit')
      expect(trial.retained > 0 && trial.retained <= limit, prefix(cache + '/有界回收'), { actual: trial.retained, limit })
      if (mode === 'trace') {
        for (let index = 0; index < 8; index++) await call('frame')
        trial.trace = await stopTrace(cdp, path.join(destination, cache + '.trace.json.gz'))
        const expected = ['首屏挂载', ...trial.phases.map(value => value.name)]
        expect(JSON.stringify(trial.trace.map(value => value.name)) === JSON.stringify(expected),
          prefix(cache + '/完整动作时间线'), trial.trace.map(value => value.name))
        for (const summary of trial.trace) {
          if (!trial.phases.some(value => value.name === summary.name && value.moving && value.nativeInput)) continue
          expect(summary.motions.length > 0, prefix(cache + '/' + summary.name + '/合成运动区间'), summary)
          for (const motion of summary.motions) {
            expect(motion.missed.length === 0, prefix(cache + '/' + summary.name + '/120Hz完整呈现'), motion)
            expect(motion.missingStarts.length === 0 && motion.cadence.sequenceGaps.length === 0,
              prefix(cache + '/' + summary.name + '/合成刷新槽连续'), motion)
            expect(motion.at120Hz, prefix(cache + '/' + summary.name + '/实际120Hz合成节奏'), motion.cadence)
          }
        }
      }
      if (mode === 'audit') await page.screenshot({ path: path.join(destination, cache + '.png') })
      expect(await call('unmount') === 0, prefix(cache + '/卸载'), '根节点仍有内容')
      await delay(300)
      expect(await page.locator('main > *').count() === 0, prefix(cache + '/卸载后异步回流'), '出现残余元素')
    }
  } finally {
    try { await context.close() }
    catch (error) { expect(false, prefix('清理页面失败'), error instanceof Error ? error.stack : String(error)) }
  }
}

await fs.mkdir(destination, { recursive: true })
/** 任何退出路径都关闭自己创建的浏览器和服务。 */
let browser: Browser | undefined
let server: PreviewServer | undefined
try {
  await freezeSources()
  await build({
    configFile: false, root: fixture, base: './', resolve: { alias: { '@': path.join(repo, 'src') } },
    plugins: [solid({ performanceTracks: false })],
    build: { target: 'esnext', outDir: app, minify: false },
  })
  console.log('生产构建已冻结', destination)
  server = await preview({ configFile: false, root: fixture, build: { outDir: app }, preview: { host: '127.0.0.1', port: 0 } })
  try {
    report.displayConfiguration = readDisplayConfiguration()
    /** 独立窗口只有一个活动输出时才可认领其物理信号；桌面虚拟频率另存作诊断。 */
    const paths = report.displayConfiguration.paths
    const physical = paths[0]?.targetSignal?.vSyncFreq
    expect(present && paths.length === 1 && paths[0].target.available && !!physical
      && isAtLeast120Hz(physical.numerator, physical.denominator), '实际120Hz显示输出', { present, paths })
  } catch (error) {
    expect(false, '读取实际显示输出', error instanceof Error ? error.stack : String(error))
  }
  browser = await chromium.launch({ channel: 'msedge', headless: !present, ignoreDefaultArgs: ['--hide-scrollbars'] })
  report.browser = browser.version()
  for (const mode of ['clock', 'trace', 'audit'] satisfies MeasurementMode[]) {
    try { await exercise(browser, server.resolvedUrls!.local[0], mode) }
    catch (error) { expect(false, mode + '/取证失败', error instanceof Error ? error.stack : String(error)) }
  }
} catch (error) {
  expect(false, '构建或环境', error instanceof Error ? error.stack : String(error))
} finally {
  // 清理本身也要失败，但不能覆盖主体错误或阻止已有验收结果归档。
  try { await browser?.close() }
  catch (error) { expect(false, '关闭测试浏览器失败', error instanceof Error ? error.stack : String(error)) }
  try { await server?.close() }
  catch (error) { expect(false, '关闭本机测试服务失败', error instanceof Error ? error.stack : String(error)) }
  const statistics = writePerformanceReport('Table', {
    ...report,
    artifacts: path.relative(repo, destination).replaceAll('\\', '/'),
    acceptance: { status: failures.length ? 'failed' : 'passed', criterion: '真实滚动期间的呈现与渲染发布边界；8ms仅作工作余量诊断，不判静止操作。' },
  }, identity)
  console.log('验收结果', failures.length ? '失败' : '通过', '统计文件', statistics, '证据目录', destination, '失败项数', failures.length)
  if (failures.length) process.exitCode = 1
}
