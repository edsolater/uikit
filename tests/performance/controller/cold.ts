/**
 * 从已经冻结的两份构建，独立比较创建到首次未读写入的累计成本。
 * 新浏览器不先跑订阅或异常场景，每对都使用新的输入与 owner，避免其它阶段的分配干扰。
 */
import { mkdir, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, preview, type PreviewServer } from 'vite'
import solid from '@solidjs/vite-plugin'
import { chromium, type Browser } from 'playwright'
import { capturePerformanceIdentity, writePerformanceReport } from '../report'
import type {} from './fixture'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const reportPath = process.argv[2]
if (!reportPath) throw Error('请传入本次冻结的ControllerComparison JSON')
const report = JSON.parse(await readFile(path.resolve(root, reportPath), 'utf8'))
const interleaved = process.argv.includes('--interleaved')
const artifacts = interleaved
  ? path.join(root, 'agents/run/controller-performance/interleaved', new Date().toISOString().replaceAll(':', '-'))
  : path.resolve(root, report.artifacts)
const identity = interleaved ? capturePerformanceIdentity(Object.keys(report.metadata.source.hashes).concat('tests/performance/controller/cold.ts')) : report.metadata.source
type Version = 'baseline' | 'current'
type Timing = ReturnType<Window['controllerCold']['run']>
const samples: Array<{ round: number; version: Version; timing: Timing; counts: ReturnType<Window['controllerCold']['verify']> }> = []
const servers: PreviewServer[] = []
const failures: string[] = []
let browser: Browser | undefined
function distribution(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  const medianMs = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
  return { samplesMs: values, count: values.length, minMs: sorted[0], medianMs, maxMs: sorted.at(-1) }
}
try {
  if (interleaved) {
    await mkdir(artifacts, { recursive: true })
    for (const version of ['baseline', 'current'] satisfies Version[]) await build({ configFile: false,
      root: path.join(root, 'tests/performance/controller'),
      resolve: { alias: {
        '@/components/tools/createPropsController': version === 'baseline'
          ? path.join(root, 'agents/run/controller-performance/baseline-865fb41d/src/components/tools/propDefinition.ts')
          : path.join(root, 'src/components/tools/createPropsController.ts'),
        '@': version === 'baseline' ? path.join(root, 'agents/run/controller-performance/baseline-865fb41d/src') : path.join(root, 'src') } },
      define: { __CONTROLLER_MODEL__: JSON.stringify(version) }, plugins: [solid({ performanceTracks: false })],
      build: { target: 'esnext', outDir: path.join(artifacts, version), minify: false } })
  }
  for (const version of ['baseline', 'current'] satisfies Version[]) servers.push(await preview({ configFile: false,
    root: path.join(root, 'tests/performance/controller'), build: { outDir: path.join(artifacts, version) },
    preview: { host: '127.0.0.1', port: 0 } }))
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const page = await browser.newPage()
  page.on('pageerror', error => failures.push(error.message))
  await page.goto(servers[0].resolvedUrls!.local[0])
  await page.waitForFunction(() => !!window.controllerBenchmark)
  await page.evaluate(() => { window.controllerVersions = { baseline: window.controllerBenchmark, current: window.controllerBenchmark } })
  const html = await readFile(path.join(artifacts, 'current/index.html'), 'utf8')
  const modulePath = html.match(/<script[^>]*src="([^"]+)"/)![1]
  await page.evaluate(async url => { await import(/* @vite-ignore */ url); window.controllerVersions.current = window.controllerBenchmark }, new URL(modulePath, servers[1].resolvedUrls!.local[0]).href)
  for (let round = -1; round < 10; round++) {
    const order: Version[] = round % 2 ? ['current', 'baseline'] : ['baseline', 'current']
    for (const version of order) {
      await page.evaluate(({ version, interleaved }) => { window.controllerCold = window.controllerVersions[version].prepareCold(1000, interleaved ? 'interleaved' : 'segmented') }, { version, interleaved })
      try {
        const timing = await page.evaluate(() => window.controllerCold.run())
        const counts = await page.evaluate(() => window.controllerCold.verify())
        if (counts.model !== version) throw Error('独立冷写模型身份不符')
        if (round >= 0) samples.push({ round, version, timing, counts })
      } finally { await page.evaluate(() => window.controllerCold.close()) }
    }
  }
} catch (error) {
  failures.push(error instanceof Error ? error.stack ?? error.message : String(error))
} finally {
  await browser?.close()
  for (const server of servers) await server.close()
  const phases = interleaved ? ['totalMs'] as const : ['createMs', 'lookupMs', 'firstSetMs', 'totalMs'] as const
  const results = (['baseline', 'current'] satisfies Version[]).map(version => ({ version,
    phases: Object.fromEntries(phases.map(phase => [phase, distribution(samples.filter(sample => sample.version === version).map(sample => sample.timing[phase]))])) }))
  const comparisons = phases.map(phase => ({ phase,
    changeMs: results[1].phases[phase].medianMs - results[0].phases[phase].medianMs,
    pairedChangeMs: distribution(results[1].phases[phase].samplesMs.map((value, index) => value - results[0].phases[phase].samplesMs[index])),
  }))
  const target = writePerformanceReport(interleaved ? 'ControllerInterleavedComparison' : 'ControllerColdComparison', {
    comparison: reportPath, baseline: report.baseline, environment: report.environment,
    method: { instances: 1000, pairs: 10, warmupPairs: 1, order: '同页10对AB/BA',
      scope: '独立新浏览器，仅执行冷创建/lookup/首次set；没有其它trial的订阅或new-only异常分配',
      sequence: interleaved ? '与主trial相同的逐实例create→lookup→set循环，末尾flush，只测total，不插每项timer' : '批量创建、批量lookup、批量首次set',
      input: interleaved ? '两版都用初值 i+1 的普通字段，计时外预读一次，无计数 getter' : '相同计数 getter，来源初值 i+1',
      timing: interleaved ? 'Source及普通data记录在计时前创建并预读，累计含1000个字段引擎owner创建、逐实例首次lookup/首次set及末尾flush；无计数getter或item timer' : '输入源在计时前准备，累计含1000个字段引擎owner创建、首次lookup、首次set和flush；getter计数对双方相同',
      checks: '计时外检查写入和后续跟随。旧版只写本地，当前版写入传入的 State。' +
        (interleaved ? '' : '分段模式另检查每个输入 getter 在计时内恰好执行一次。'),
      interpretation: '独立试验没有已有订阅。主试验首写前旧版来源为 i+1，当前版为 i+2，当前版写入还会通知已有订阅者。两组耗时不能直接等同。' },
    statisticsTool: { file: 'tests/performance/controller/cold.ts', sha256: createHash('sha256').update(await readFile(fileURLToPath(import.meta.url))).digest('hex'), median: '偶数样本取中间两个值的均值' },
    correctness: { status: failures.length ? 'failed' : 'passed', completedSamples: samples.length, expectedSamples: 20, failures },
    performance: { acceptance: 'unassessed', reason: '定位冷首写成本，未设任意毫秒通过线。' },
    artifacts: path.relative(root, artifacts).replaceAll('\\', '/'), samples, results, comparisons,
  }, identity)
  console.log('Controller独立冷首写', failures.length ? '失败' : '完成', target)
  if (failures.length) process.exitCode = 1
}
