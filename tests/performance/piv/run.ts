/**
 * Piv 的真实浏览器成本基线。
 *
 * 在同一生产页面交替采样 Piv 与相同结果的原生 DOM，记录各操作原始耗时与分布。
 *
 * 断言验证行为，时间只建立可复查基线，不从毫秒数推导帧率或发明性能通过线。
 */
import { mkdir } from 'node:fs/promises'
import { cpus, platform, release } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, preview, type PreviewServer } from 'vite'
import solid from '@solidjs/vite-plugin'
import { chromium, type Browser } from 'playwright'
import { capturePerformanceIdentity, writePerformanceReport } from '../report'
import type { PivBenchmark, Scenario, Variant } from './fixture'

/** 计时归一到相同批量节点数，单位成本不是单节点独立延时。 */
function summarize(values: number[], count: number) {
  const sorted = [...values].sort((a, b) => a - b)
  return { count: values.length, samplesMs: values, minMs: sorted[0], medianMs: sorted[Math.floor(sorted.length / 2)],
    maxMs: sorted[sorted.length - 1], medianMicrosecondsPerNode: sorted[Math.floor(sorted.length / 2)] * 1000 / count }
}

/** 样本的变体、场景和轮次固定，实际操作由页面共同接口完成。 */
interface Sample {
  round: number
  variant: Variant
  scenario: Scenario
  result: Awaited<ReturnType<PivBenchmark['trial']>>
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const fixture = path.join(root, 'tests/performance/piv')
const artifacts = path.join(root, 'agents/run/piv-performance', new Date().toISOString().replaceAll(':', '-'))
const output = path.join(artifacts, 'production')
const count = 1000
const rounds = 5
const samples: Sample[] = []
const failures: string[] = []
const identity = capturePerformanceIdentity([
  'src/components/Piv/Component.tsx', 'src/components/Piv/Dode.tsx', 'src/components/Piv/html-props.ts',
  'src/components/Piv/html-prop-binding.ts', 'src/components/Piv/style-binding.ts',
  'src/components/Piv/plugin/mergePivProps.ts', 'src/components/tools/parseStyleConfigProps.ts',
  'tests/performance/piv/fixture.tsx', 'tests/performance/piv/run.ts',
])
let browser: Browser | undefined
let server: PreviewServer | undefined
let browserVersion: string | undefined
let isolation: Awaited<ReturnType<PivBenchmark['isolation']>> | undefined
await mkdir(artifacts, { recursive: true })

try {
  await build({ configFile: false, root: fixture, resolve: { alias: { '@': path.join(root, 'src') } },
    plugins: [solid({ performanceTracks: false })], build: { target: 'esnext', outDir: output, minify: false } })
  server = await preview({ configFile: false, root: fixture, build: { outDir: output }, preview: { host: '127.0.0.1', port: 0 } })
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  browserVersion = browser.version()
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  page.on('pageerror', error => failures.push(error.message))
  await page.goto(server.resolvedUrls!.local[0])
  await page.waitForFunction(() => !!window.pivBenchmark)
  isolation = await page.evaluate(() => window.pivBenchmark.isolation())
  for (const scenario of ['bare', 'declared'] satisfies Scenario[]) {
    // 同页双方各自预热一轮，避免把初次模块/样式初始化混为每次挂载成本。
    for (const variant of ['native', 'piv'] satisfies Variant[]) {
      await page.evaluate(({ variant, scenario, count }) => window.pivBenchmark.trial(variant, scenario, count), { variant, scenario, count })
    }
    for (let round = 0; round < rounds; round++) {
      const order: Variant[] = round % 2 ? ['native', 'piv'] : ['piv', 'native']
      for (const variant of order) {
        const result = await page.evaluate(({ variant, scenario, count }) => window.pivBenchmark.trial(variant, scenario, count), { variant, scenario, count })
        samples.push({ round, variant, scenario, result })
      }
    }
  }
} catch (error) {
  failures.push(error instanceof Error ? error.stack ?? error.message : String(error))
} finally {
  await browser?.close()
  await server?.close()
  const results = (['bare', 'declared'] satisfies Scenario[]).map(scenario => ({
    scenario,
    variants: Object.fromEntries((['native', 'piv'] satisfies Variant[]).map(variant => {
      const selected = samples.filter(sample => sample.scenario === scenario && sample.variant === variant)
      const phases = Object.keys(selected[0]?.result.samples ?? {})
      return [variant, Object.fromEntries(phases.map(phase => [phase, summarize(selected.map(sample => sample.result.samples[phase]), count)]))]
    })),
  }))
  const target = writePerformanceReport('Piv', {
    environment: { bun: process.versions.bun, runtimeExecutable: process.execPath, browser: browserVersion,
      browserMode: 'headless', buildMode: 'production', performanceTracks: false,
      viewport: [1280, 720], deviceScaleFactor: 1, platform: platform(), release: release(),
      cpu: cpus()[0].model, logicalCpus: cpus().length },
    method: { nodesPerBatch: count, rounds, warmupRoundsPerVariant: 1, order: '同页AB/BA交替',
      timing: 'JS操作与flush之和，DOM断言和后续布局读取在计时区间外',
      nativeMeaning: '相同可观察DOM结果的直接操作下限；差距含框架和Piv，不代表FPS' },
    correctness: { status: failures.length ? 'failed' : 'passed', failures, isolation },
    performance: { acceptance: 'unassessed', reason: '建立实际成本基线，没有统一毫秒验收阈值。' },
    artifacts: path.relative(root, artifacts).replaceAll('\\', '/'),
    samples, results,
  }, identity)
  console.log('Piv行为验证', failures.length ? '失败' : '通过', '统计文件', target)
  if (failures.length) process.exitCode = 1
}
