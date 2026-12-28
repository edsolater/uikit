/**
 * 运行最少分层对照，先定位开销在哪个边界出现，再用独立计数或阶段 profile 判断原因。
 * 增量不是可相加的必要成本比例；低层对照只匹配选定的可观察序列。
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
import type { AttributionLayer, AttributionPhase, AttributionScenario, PivAttribution } from './attribution'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const fixture = path.join(root, 'tests/performance/piv')
const artifacts = path.join(root, 'agents/run/piv-attribution', new Date().toISOString().replaceAll(':', '-'))
const output = path.join(artifacts, 'production')
const baselinePath = process.argv[2]
const baselineReport = baselinePath ? JSON.parse(await readFile(path.resolve(root, baselinePath), 'utf8')) : undefined
const identity = capturePerformanceIdentity([
  'src/components/Piv/Component.tsx', 'src/components/Piv/Dode.tsx', 'src/components/Piv/html-props.ts',
  'src/components/Piv/html-prop-binding.ts', 'src/components/Piv/style-binding.ts',
  'src/components/Piv/plugin/mergePivProps.ts', 'tests/performance/piv/attribution.tsx',
  'tests/performance/piv/attribution-run.ts', 'src/components/tools/propsDeclaration/shadowProps.ts',
  'src/components/tools/propsDeclaration/plugins.ts',
])
if (baselineReport && baselineReport.metadata.source.hashes['tests/performance/piv/attribution.tsx'] !== identity.hashes['tests/performance/piv/attribution.tsx']) {
  throw Error('两侧必须使用相同归因fixture，不能把工作量变化当作优化')
}
type Version = 'baseline' | 'current'
declare global { interface Window { attributionVersions: Record<Version, PivAttribution> } }
type Sample = { round: number; version: Version; layer: AttributionLayer; scenario: AttributionScenario; samplesMs: Partial<Record<AttributionPhase, number>> }
const versions: Version[] = baselineReport ? ['baseline', 'current'] : ['current']
const samples: Sample[] = []
const failures: string[] = []
let browser: Browser | undefined
let server: PreviewServer | undefined
let baselineServer: PreviewServer | undefined
let browserVersion: string | undefined
let stylesheetHash: string | undefined

/** 同页两版本共用样式，只在构建产物完全一致时允许对照。 */
async function readStylesheetHash(output: string) {
  const html = await readFile(path.join(output, 'attribution.html'), 'utf8')
  const css = html.match(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/)![1]
  return createHash('sha256').update(await readFile(path.join(output, css.replace(/^\//, '')))).digest('hex')
}

/** 静态输入不重复执行没有差别的 signal/State 模板，动态输入才单独分出 State 读取对照。 */
function layersFor(scenario: AttributionScenario): AttributionLayer[] {
  return scenario === 'empty' || scenario === 'static'
    ? ['native', 'solid-signal', 'dode', 'piv']
    : ['native', 'solid-signal', 'solid-state', 'dode', 'piv']
}

/** 标题、文本与颜色分别测量，避免把内容渲染成本误认作 HTML 字段绑定成本。 */
function phasesFor(scenario: AttributionScenario): AttributionPhase[] {
  return ['mount', ...(scenario === 'dynamic' || scenario === 'layered' ? ['title', 'text', 'color'] as const : []),
    ...(scenario === 'layered' ? ['clear'] as const : []), 'dispose']
}

function distribution(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  return { samplesMs: values, count: values.length, minMs: sorted[0], medianMs: sorted[Math.floor(sorted.length / 2)], maxMs: sorted.at(-1) }
}

try {
  await mkdir(artifacts, { recursive: true })
  await build({ configFile: false, root: fixture, resolve: { alias: { '@': path.join(root, 'src') } },
    plugins: [solid({ performanceTracks: false })], build: { target: 'esnext', outDir: output, minify: false,
      rollupOptions: { input: path.join(fixture, 'attribution.html') } } })
  server = await preview({ configFile: false, root: fixture, build: { outDir: output }, preview: { host: '127.0.0.1', port: 0 } })
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  browserVersion = browser.version()
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  page.on('pageerror', error => failures.push(error.message))
  await page.goto(new URL('attribution.html', server.resolvedUrls!.local[0]).href)
  await page.waitForFunction(() => !!window.pivAttribution)
  await page.evaluate(() => { window.attributionVersions = { current: window.pivAttribution, baseline: window.pivAttribution } })
  if (baselineReport) {
    const baselineOutput = path.resolve(root, baselineReport.artifacts, 'production')
    stylesheetHash = await readStylesheetHash(output)
    if (stylesheetHash !== await readStylesheetHash(baselineOutput)) throw Error('两版本CSS不同，不能共用页面样式对照')
    baselineServer = await preview({ configFile: false, root: fixture, build: { outDir: baselineOutput }, preview: { host: '127.0.0.1', port: 0 } })
    const html = await readFile(path.join(baselineOutput, 'attribution.html'), 'utf8')
    const modulePath = html.match(/<script[^>]*src="([^"]+)"/)![1]
    const url = new URL(modulePath, baselineServer.resolvedUrls!.local[0]).href
    // 当前引用已经捕获；基线加载完立即保存其API，两个运行时不交换Source或owner。
    await page.evaluate(async url => { await import(/* @vite-ignore */ url); window.attributionVersions.baseline = window.pivAttribution }, url)
  }
  for (const scenario of ['empty', 'static', 'dynamic', 'layered'] satisfies AttributionScenario[]) {
    const layers = layersFor(scenario)
    for (let round = -1; round < 5; round++) {
      const offset = Math.max(round, 0) % layers.length
      const order = layers.slice(offset).concat(layers.slice(0, offset))
      for (const layer of order) {
        for (const version of round % 2 ? [...versions].reverse() : versions) {
          await page.evaluate(({ version, layer, scenario }) => { window.attributionSession = window.attributionVersions[version].prepare(layer, scenario, 1000) }, { version, layer, scenario })
          const samplesMs: Sample['samplesMs'] = {}
          try {
            for (const phase of phasesFor(scenario)) {
              samplesMs[phase] = await page.evaluate(phase => window.attributionSession.run(phase), phase)
              await page.evaluate(phase => window.attributionSession.verify(phase), phase)
            }
            if (round >= 0) samples.push({ round, version, layer, scenario, samplesMs })
          } finally { await page.evaluate(() => window.attributionSession.close()) }
        }
      }
    }
  }
} catch (error) {
  failures.push(error instanceof Error ? error.stack ?? error.message : String(error))
} finally {
  await browser?.close()
  await server?.close()
  await baselineServer?.close()
  const results = (['empty', 'static', 'dynamic', 'layered'] satisfies AttributionScenario[]).map(scenario => ({
    scenario, layers: layersFor(scenario).flatMap(layer => versions.map(version => ({ layer, version,
      phases: Object.fromEntries(phasesFor(scenario).map(phase => [phase,
        distribution(samples.filter(sample => sample.layer === layer && sample.scenario === scenario && sample.version === version).map(sample => sample.samplesMs[phase]!)),
      ])),
    }))),
  }))
  const comparisons = baselineReport ? results.map(result => ({ scenario: result.scenario,
    layers: layersFor(result.scenario).map(layer => {
      const baseline = result.layers.find(item => item.layer === layer && item.version === 'baseline')!.phases
      const current = result.layers.find(item => item.layer === layer && item.version === 'current')!.phases
      return { layer, phases: Object.fromEntries(phasesFor(result.scenario).map(phase => [phase, {
        changeMs: current[phase].medianMs - baseline[phase].medianMs,
        changePercent: (current[phase].medianMs / baseline[phase].medianMs - 1) * 100,
        pairedChangeMs: distribution(current[phase].samplesMs.map((value, index) => value - baseline[phase].samplesMs[index])),
      }])) }
    }),
  })) : undefined
  const target = writePerformanceReport(baselineReport ? 'PivAttributionComparison' : 'PivAttribution', {
    baseline: baselineReport ? { report: baselinePath, source: baselineReport.metadata.source, artifacts: baselineReport.artifacts } : undefined,
    environment: { bun: process.versions.bun, runtimeExecutable: process.execPath, browser: browserVersion,
      browserMode: 'headless', buildMode: 'production', cpu: cpus()[0].model, viewport: [1280, 720], deviceScaleFactor: 1 },
    method: { nodesPerBatch: 1000, rounds: 5, combinations: 18, versions, warmupRounds: 1, order: '同页层级轮换起点，两版本每轮AB/BA交替', stylesheetHash,
      timing: '每阶段JS操作加flush；来源、数据和宿主创建以及DOM断言均在计时外，不含布局/绘制',
      equivalence: '匹配本次静态字段与选定更新/clear回退序列，不实现Piv完整声明或Plugin契约。低层也清理本次接管字段和子内容。',
      interpretation: '逐场景/阶段观察边界，不把耗时差相加为必要成本分摊，原生是命令式操作下限。' },
    correctness: { status: failures.length ? 'failed' : 'passed', completedSamples: samples.length, expectedSamples: 90 * versions.length, failures },
    performance: { acceptance: 'unassessed', reason: '用于归因定位，没有统一毫秒阈值。' },
    artifacts: path.relative(root, artifacts).replaceAll('\\', '/'), samples, results, comparisons,
  }, identity)
  console.log('Piv分层归因', failures.length ? '失败' : '完成', target)
  if (failures.length) process.exitCode = 1
}
