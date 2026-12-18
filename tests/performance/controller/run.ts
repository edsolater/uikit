/**
 * 同页比较提交版属性入口与新函数入口的 Controller 字段引擎。
 * 只统计实际字段工作；省略字段行为独列，不伪装成旧版同量对照。
 */
import { mkdir, readFile } from 'node:fs/promises'
import { cpus } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, preview, type PreviewServer } from 'vite'
import solid from '@solidjs/vite-plugin'
import { chromium, type Browser } from 'playwright'
import { capturePerformanceIdentity, writePerformanceReport } from '../report'
import type { ControllerBenchmark } from './fixture'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const fixture = path.join(root, 'tests/performance/controller')
const frozen = path.join(root, 'agents/run/controller-performance/baseline-865fb41d')
const baseline = JSON.parse(await readFile(path.join(frozen, 'source.json'), 'utf8'))
const artifacts = path.join(root, 'agents/run/controller-performance', new Date().toISOString().replaceAll(':', '-'))
const identity = capturePerformanceIdentity([
  'src/components/tools/createPropsController.ts', 'src/components/tools/kit/createKitProps.ts',
  'src/components/tools/kit/kit.ts', 'src/components/tools/kit/controllerRegistry.ts',
  'src/foundation/createState/state-proxy.ts', 'src/foundation/createState/core.ts', 'tests/performance/controller/fixture.ts',
  'tests/performance/controller/run.ts',
])
type Version = 'baseline' | 'current'
type Sample = { round: number; version: Version; result: ReturnType<ControllerBenchmark['trial']> }
const samples: Sample[] = []
const laziness: Partial<Record<Version, ReturnType<ControllerBenchmark['laziness']>>> = {}
const failures: string[] = []
const servers: PreviewServer[] = []
let browser: Browser | undefined
let browserVersion: string | undefined

function distribution(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  return { samplesMs: values, count: values.length, minMs: sorted[0], medianMs: sorted[Math.floor(sorted.length / 2)], maxMs: sorted.at(-1) }
}

try {
  await mkdir(artifacts, { recursive: true })
  for (const version of ['baseline', 'current'] satisfies Version[]) {
    const output = path.join(artifacts, version)
    await build({ configFile: false, root: fixture,
      resolve: { alias: {
        '@/components/tools/createPropsController': version === 'baseline'
          ? path.join(root, 'agents/run/controller-performance/baseline-865fb41d/src/components/tools/propDefinition.ts')
          : path.join(root, 'src/components/tools/createPropsController.ts'),
        '@': version === 'baseline' ? path.join(frozen, 'src') : path.join(root, 'src') } },
      define: { __CONTROLLER_MODEL__: JSON.stringify(version) }, plugins: [solid({ performanceTracks: false })],
      build: { target: 'esnext', outDir: output, minify: false } })
    servers.push(await preview({ configFile: false, root: fixture, build: { outDir: output }, preview: { host: '127.0.0.1', port: 0 } }))
  }
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  browserVersion = browser.version()
  const page = await browser.newPage()
  page.on('pageerror', error => failures.push(error.message))
  await page.goto(servers[0].resolvedUrls!.local[0])
  await page.waitForFunction(() => !!window.controllerBenchmark)
  await page.evaluate(() => { window.controllerVersions = { baseline: window.controllerBenchmark, current: window.controllerBenchmark } })
  const html = await readFile(path.join(artifacts, 'current/index.html'), 'utf8')
  const entry = html.match(/<script[^>]*src="([^"]+)"/)![1]
  await page.evaluate(async url => { await import(/* @vite-ignore */ url); window.controllerVersions.current = window.controllerBenchmark }, new URL(entry, servers[1].resolvedUrls!.local[0]).href)
  for (const version of ['baseline', 'current'] satisfies Version[]) {
    laziness[version] = await page.evaluate(version => window.controllerVersions[version].laziness(), version)
    await page.evaluate(version => window.controllerVersions[version].trial(1000), version)
  }
  for (let round = 0; round < 5; round++) {
    const order: Version[] = round % 2 ? ['current', 'baseline'] : ['baseline', 'current']
    for (const version of order) {
      const result = await page.evaluate(version => window.controllerVersions[version].trial(1000), version)
      if (result.model !== version) throw Error('捕获的实验API与模型身份不符')
      samples.push({ round, version, result })
    }
  }
} catch (error) {
  failures.push(error instanceof Error ? error.stack ?? error.message : String(error))
} finally {
  await browser?.close()
  for (const server of servers) await server.close()
  const results = (['baseline', 'current'] satisfies Version[]).map(version => {
    const selected = samples.filter(sample => sample.version === version)
    return { version, phases: Object.fromEntries(Object.keys(selected[0]?.result.samplesMs ?? {}).map(phase =>
      [phase, distribution(selected.map(sample => sample.result.samplesMs[phase]))])) }
  })
  const comparisons = Object.keys(results[0].phases).map(phase => {
    const baseline = results[0].phases[phase]
    const current = results[1].phases[phase]
    return { phase, changeMs: current.medianMs - baseline.medianMs,
      changePercent: baseline.medianMs ? (current.medianMs / baseline.medianMs - 1) * 100 : null,
      pairedChangeMs: distribution(current.samplesMs.map((value, index) => value - baseline.samplesMs[index])) }
  })
  const target = writePerformanceReport('ControllerComparison', {
    baseline, environment: { bun: process.versions.bun, runtimeExecutable: process.execPath, browser: browserVersion,
      browserMode: 'headless', buildMode: 'production', cpu: cpus()[0].model },
    method: { instances: 1000, rounds: 5, warmupRounds: 1, order: '同页AB/BA，独立运行时与所属作用域',
      scope: 'createPropsController字段引擎；不包含完整Kit/Marker/DOM挂载，公共Controller实际接线另由行为tests验证',
      adapter: 'baseline states.count对应controller.props.count；current getPropStateProxy(count)对应controller.props(count)，仅实验区分，不保留生产双API',
      timing: 'JS工作与flush；Source输入构造、断言、订阅登记和释放在阶段计时外',
      readSemantics: 'read先对1000个字段首次取值，再重复读取，总计10000次；旧版可能已在lookup初始化，新版把这部分推迟到read，不能当成纯热读取比较',
      operations: { createUnread: 1000, firstLookup: 1000, cachedLookup: 10000, read: 10000,
        sourceUpdate: 1000, setSubscribed: 1000, createLookupFirstSet: 1000,
        missingLookupRead: 1000, missingFirstSet: 1000 },
      cumulative: 'createLookupFirstSet 包括新实例创建、首次查询和读取前首次写入。来源复用上一阶段的输入，当前版写入还会通知已有订阅者。',
      newContract: '省略字段首次写入只列 current。已有 State 的写入转交来源，旧版只改变本地值。' },
    laziness, correctness: { status: failures.length ? 'failed' : 'passed', failures, completedSamples: samples.length, expectedSamples: 10 },
    performance: { acceptance: 'unassessed', reason: '新旧模型实际成本对照，不设任意耗时通过线。' },
    artifacts: path.relative(root, artifacts).replaceAll('\\', '/'), samples, results, comparisons,
  }, identity)
  console.log('Controller字段引擎', failures.length ? '失败' : '完成', target)
  if (failures.length) process.exitCode = 1
}
