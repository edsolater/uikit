/**
 * 在同一浏览器页面交替执行提交基线与当前 Piv，避免把两次运行的环境波动当作优化收益。
 * 两份生产构建保留各自的运行时与 trial，工作量、flush 和计时外断言沿用正式基准。
 */
import { mkdir, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { cpus } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, preview, type PreviewServer } from 'vite'
import solid from '@solidjs/vite-plugin'
import { chromium, type Browser } from 'playwright'
import { capturePerformanceIdentity, writePerformanceReport } from '../report'
import type { PivBenchmark, Scenario } from './fixture'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const baselineReportPath = process.argv[2]
if (!baselineReportPath) throw Error('请传入已冻结 Piv 基线 JSON 的路径')
const baselineReport = JSON.parse(await readFile(path.resolve(root, baselineReportPath), 'utf8'))
const baseline = path.resolve(root, baselineReport.artifacts, 'production')
const artifacts = path.join(root, 'agents/run/piv-comparison', new Date().toISOString().replaceAll(':', '-'))
const current = path.join(artifacts, 'production')
const fixture = path.join(root, 'tests/performance/piv')
const identity = capturePerformanceIdentity(Object.keys(baselineReport.metadata.source.hashes).concat('tests/performance/piv/compare.ts'))
if (identity.hashes['tests/performance/piv/fixture.tsx'] !== baselineReport.metadata.source.hashes['tests/performance/piv/fixture.tsx']) {
  throw Error('对照两侧必须使用相同 fixture，不能把工作量变化当作优化')
}
type Version = 'baseline' | 'current'
type Sample = { round: number; version: Version; scenario: Scenario; result: Awaited<ReturnType<PivBenchmark['trial']>> }
declare global { interface Window { pivVersions: Record<Version, PivBenchmark> } }
const samples: Sample[] = []
const failures: string[] = []
const servers: PreviewServer[] = []
let browser: Browser | undefined
let browserVersion: string | undefined
let stylesheetHash: string | undefined

/** 两侧共用页面样式时，先证明它们构建出的样式完全相同。 */
async function readStylesheetHash(output: string) {
  const html = await readFile(path.join(output, 'index.html'), 'utf8')
  const file = html.match(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/)![1]
  return createHash('sha256').update(await readFile(path.join(output, file.replace(/^\//, '')))).digest('hex')
}

/** 保留原始样本；每个阶段都是相同 1000 节点工作量，不混入原生对照或 profile 数据。 */
function summarize(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  return { samplesMs: values, count: values.length, minMs: sorted[0],
    medianMs: sorted[Math.floor(sorted.length / 2)], maxMs: sorted.at(-1) }
}

try {
  await mkdir(artifacts, { recursive: true })
  await build({ configFile: false, root: fixture, resolve: { alias: { '@': path.join(root, 'src') } },
    plugins: [solid({ performanceTracks: false })], build: { target: 'esnext', outDir: current, minify: false } })
  stylesheetHash = await readStylesheetHash(current)
  if (stylesheetHash !== await readStylesheetHash(baseline)) throw Error('两侧样式不同，不能共用页面样式进行对比')
  for (const output of [current, baseline]) servers.push(await preview({ configFile: false, root: fixture,
    build: { outDir: output }, preview: { host: '127.0.0.1', port: 0 } }))
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  browserVersion = browser.version()
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  page.on('pageerror', error => failures.push(error.message))
  await page.goto(servers[0].resolvedUrls!.local[0])
  await page.waitForFunction(() => !!window.pivBenchmark)
  const html = await readFile(path.join(baseline, 'index.html'), 'utf8')
  const modulePath = html.match(/<script[^>]*src="([^"]+)"/)![1]
  const baselineModule = new URL(modulePath, servers[1].resolvedUrls!.local[0]).href
  await page.evaluate(async url => {
    const current = window.pivBenchmark
    await import(/* @vite-ignore */ url)
    window.pivVersions = { current, baseline: window.pivBenchmark }
  }, baselineModule)
  for (const version of ['baseline', 'current'] satisfies Version[]) {
    await page.evaluate(version => window.pivVersions[version].isolation(), version)
  }
  for (const scenario of ['bare', 'declared'] satisfies Scenario[]) {
    for (const version of ['baseline', 'current'] satisfies Version[]) {
      await page.evaluate(({ version, scenario }) => window.pivVersions[version].trial('piv', scenario, 1000), { version, scenario })
    }
    for (let round = 0; round < 5; round++) {
      const order: Version[] = round % 2 ? ['current', 'baseline'] : ['baseline', 'current']
      for (const version of order) {
        const result = await page.evaluate(({ version, scenario }) => window.pivVersions[version].trial('piv', scenario, 1000), { version, scenario })
        samples.push({ round, version, scenario, result })
      }
    }
  }
} catch (error) {
  failures.push(error instanceof Error ? error.stack ?? error.message : String(error))
} finally {
  await browser?.close()
  for (const server of servers) await server.close()
  const results = (['bare', 'declared'] satisfies Scenario[]).map(scenario => {
    const selected = samples.filter(sample => sample.scenario === scenario)
    return { scenario, phases: Object.keys(selected[0]?.result.samples ?? {}).map(phase => {
      const baseline = summarize(selected.filter(sample => sample.version === 'baseline').map(sample => sample.result.samples[phase]))
      const current = summarize(selected.filter(sample => sample.version === 'current').map(sample => sample.result.samples[phase]))
      const pairedChangeMs = summarize(current.samplesMs.map((value, index) => value - baseline.samplesMs[index]))
      return { phase, baseline, current, changeMs: current.medianMs - baseline.medianMs,
        changePercent: (current.medianMs / baseline.medianMs - 1) * 100, pairedChangeMs }
    }) }
  })
  const target = writePerformanceReport('PivComparison', {
    baseline: { report: baselineReportPath, source: baselineReport.metadata.source, artifacts: baselineReport.artifacts },
    environment: { bun: process.versions.bun, runtimeExecutable: process.execPath, browser: browserVersion,
      browserMode: 'headless', buildMode: 'production', viewport: [1280, 720], deviceScaleFactor: 1, cpu: cpus()[0].model },
    method: { nodesPerBatch: 1000, rounds: 5, order: '同页基线与当前版本AB/BA交替',
      timing: '沿用相同trial：JS操作及flush；DOM断言与布局读取在计时外', stylesheetHash,
      comparison: 'changeMs/Percent为两侧分布中位数之差/比例；pairedChangeMs为同轮当前减基线的分布' },
    correctness: { status: failures.length ? 'failed' : 'passed', failures },
    performance: { acceptance: 'unassessed', reason: '比较已提交基线与当前实现，不设任意耗时门槛。' },
    artifacts: path.relative(root, artifacts).replaceAll('\\', '/'), samples, results,
  }, identity)
  console.log('Piv同页对比', failures.length ? '失败' : '完成', target)
  if (failures.length) process.exitCode = 1
}
