/**
 * State 与 Solid 原生实现的可重复性能验收。
 *
 * 先验证公开结果与业务计算次数，再独立测量构造、读取、更新和来源恢复；输出原始样本与环境记录。
 *
 * 通过专用命令运行，不进入普通单测，不把机器噪声或两种求值策略的差异设为失败比率。
 */
import assert from 'node:assert/strict'
import { createHash, hash } from 'node:crypto'
import { globSync, readFileSync } from 'node:fs'
import { cpus, platform, release } from 'node:os'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, test } from 'vitest'
import {
  createSignal,
  createMemo,
  createRoot,
  flush,
  resolve as resolveSolidValue,
  runWithOwner,
  DEV,
} from 'solid-js'
import { createState } from '../tools/createState'
import { slice } from '../tools/slice'
import { val } from '../tools/val'
import { capturePerformanceIdentity, writePerformanceReport } from '../../../../tests/performance/report'

const root = fileURLToPath(new URL('../../../../', import.meta.url))
const rounds = 5
const calibrationTargetMs = 160
const verificationOnly = process.env.STATE_PERFORMANCE_VERIFY === '1'
const payload = Buffer.alloc(48 * 1024, 0x31)

/**
 * 产生足以观察未读更新差异的确定性业务计算，不用空循环代替实际工作。
 */
function expensive(seed) {
  payload.writeInt32LE(seed)
  return hash('sha256', payload, 'buffer').readInt32LE()
}

/**
 * 每批场景独立持有并释放原生作用域，清理耗时不进入场景的计时区间。
 * @param api - 被测实现
 * @param run - 作用域内的测量操作
 * @returns 本批测量结果
 */
function scoped(api, run) {
  return api.createRoot(dispose => {
    try {
      return run()
    } finally {
      dispose()
    }
  })
}

/**
 * 只测普通数值节点的批量构造，随后确认最后一个节点仍能正确读取。
 * @param api - 被测实现
 * @param count - 构造节点数
 * @returns ms 为本批构造耗时（毫秒）
 */
function numericCreate(api, count) {
  return scoped(api, () => {
    const start = performance.now()
    const nodes = Array.from({ length: count }, (_, n) => api.createState(n))
    const ms = performance.now() - start
    assert.equal(nodes.length, count)
    assert.equal(nodes[count - 1].accessor(), count - 1)
    return { ms }
  })
}

/**
 * 反复读取同一组已读过的节点，检查对象引用是否保持不变。
 * @param api - 被测实现
 * @param count - 读取次数（按 64 个节点一轮，传 64 的倍数）
 * @param object - 是否读取对象字段
 * @param useVal - 改用 val 读取（开启时 object 也要为 true）
 * @returns ms 为重复读取的总耗时（毫秒）
 * @example
 * hotRead(variants.uikit, 64, true, true).ms // 用 val 读完 64 个对象字段的耗时
 */
function hotRead(api, count, object, useVal) {
  return scoped(api, () => {
    const nodes = Array.from({ length: 64 }, (_, n) =>
      api.createState(object ? { n } : n),
    )
    const first = nodes.map(node => node.accessor())
    api.flush()
    let sum = 0
    const start = performance.now()
    if (useVal) {
      for (let i = 0; i < count; i++) sum += api.val(nodes[i & 63]).n
    } else if (object) {
      for (let i = 0; i < count; i++) sum += nodes[i & 63].accessor().n
    } else {
      for (let i = 0; i < count; i++) sum += nodes[i & 63].accessor()
    }
    const ms = performance.now() - start
    assert.equal(sum, (count / 64) * 2016)
    for (let i = 0; i < 64; i++) assert.equal(nodes[i].accessor(), first[i])
    return { ms }
  })
}

/**
 * 测量从写入到读出结果的总耗时，比较直接写值和按旧值更新。
 * @param api - 被测实现
 * @param count - 更新轮数
 * @param relative - 是否按前值更新
 * @returns 总耗时（毫秒）和更新函数调用次数
 * @example
 * writes(variants.uikit, 3, true).calls // 3
 * writes(variants.uikit, 3, false).calls // 0，直接写值
 */
function writes(api, count, relative) {
  return scoped(api, () => {
    const node = api.createState({ n: 0 })
    node.accessor()
    let calls = 0,
      sum = 0
    const update = value => (++calls, { n: value.n + 1 })
    // 创建归根作用域，写入按正常事件调用在 owner 外执行；上下文切换不计时。
    const ms = runWithOwner(null, () => {
      const start = performance.now()
      for (let i = 1; i <= count; i++) {
        node.set(relative ? update : { n: i })
        api.flush()
        sum += node.accessor().n
      }
      return performance.now() - start
    })
    assert.equal(sum, (count * (count + 1)) / 2)
    assert.equal(calls, relative ? count : 0)
    return { ms, calls }
  })
}

/**
 * 测量两层派生从创建到首次读取的耗时，检查每层是否只计算一次。
 * @param api - 被测实现
 * @param count - 派生链数量
 * @returns 总耗时（毫秒）和首次读取前后的计算次数
 * @example
 * const result = declareRead(variants.uikit, 2)
 * result.beforeRead // { initial: 0, mapped: 0 }
 * result.mapped // 4，两条链各映射两次
 */
function declareRead(api, count) {
  return scoped(api, () => {
    let initial = 0,
      mapped = 0,
      sum = 0
    const start = performance.now()
    const leaves = Array.from({ length: count }, (_, n) => {
      const root = api.createState(() => (++initial, { n }))
      const first = api.mapState(
        root,
        value => (++mapped, { n: value.n + 1 }),
      )
      return api.mapState(first, value => (++mapped, { n: value.n + 1 }))
    })
    api.flush()
    const beforeRead = { initial, mapped }
    for (const leaf of leaves) sum += api.val(leaf).n
    const ms = performance.now() - start
    assert.equal(beforeRead.initial, api.native ? count : 0)
    assert.equal(beforeRead.mapped, api.native ? count * 2 : 0)
    assert.equal(sum, (count * (count - 1)) / 2 + count * 2)
    assert.equal(initial, count)
    assert.equal(mapped, count * 2)
    return { ms, beforeRead, initial, mapped }
  })
}

/**
 * 分开测量准备和未读更新的耗时，比较两种实现实际计算了几次。
 * @param api - 被测实现
 * @param count - 创建后不读取的节点数
 * @returns 准备耗时、更新耗时与求值次数
 * @example
 * unread(variants.uikit, 3).calls // 0，没读就没算
 * unread(variants.native, 3).calls // 3
 */
function unread(api, count) {
  return scoped(api, () => {
    let calls = 0
    const setupStart = performance.now()
    const nodes = Array.from({ length: count }, (_, n) =>
      api.createState({ n }),
    )
    for (const node of nodes) node.accessor()
    api.flush()
    const setupMs = performance.now() - setupStart
    const update = value => (++calls, { n: expensive(value.n) })
    const ms = runWithOwner(null, () => {
      const start = performance.now()
      for (const node of nodes) node.set(update)
      api.flush()
      return performance.now() - start
    })
    assert.equal(calls, api.native ? count : 0)
    return { ms, setupMs, calls }
  })
}

/**
 * 测量本地覆盖后，上游变化让派生值恢复的耗时。
 * @param api - 被测实现
 * @param count - 覆盖与恢复的轮数
 * @returns 总耗时（毫秒）和两层派生的计算次数
 * @example
 * measureOverrideRecovery(variants.uikit, 2).mapped // 3，首次读取加两次恢复
 * measureOverrideRecovery(variants.native, 2).mapped // 5，还包括两次本地覆盖
 */
function measureOverrideRecovery(api, count) {
  return scoped(api, () => {
    const input = api.createState({ n: 0 })
    let computed = 0,
      mapped = 0,
      sum = 0
    const intermediate = api.createState(
      () => (++computed, { n: api.val(input).n + 1 }),
    )
    const leaf = api.mapState(intermediate, value => (++mapped, { n: value.n + 1 }))
    api.val(leaf)
    api.flush()
    const ms = runWithOwner(null, () => {
      const start = performance.now()
      for (let i = 1; i <= count; i++) {
        intermediate.set({ n: -1 })
        api.flush()
        input.set({ n: i })
        api.flush()
        sum += api.val(leaf).n + intermediate.accessor().n
      }
      return performance.now() - start
    })
    assert.equal(sum, count * (count + 1) + count * 3)
    assert.equal(computed, count + 1)
    assert.equal(mapped, (api.native ? 2 : 1) * count + 1)
    return { ms, computed, mapped }
  })
}

/**
 * 测量已完成值的连续切片，每次等到 Promise 交付结果。
 * @param api - 被测实现
 * @param count - 连续切片次数
 * @returns ms 为等待所有切片完成的总耗时（毫秒）
 */
async function sliceCompletedValue(api, count) {
  /** 整批读取共享一个已经持有数值的节点。 */
  const node = api.createState(7)
  let sum = 0
  const start = performance.now()
  for (let i = 0; i < count; i++) sum += await api.slice(node)
  const ms = performance.now() - start
  assert.equal(sum, count * 7)
  return { ms }
}

const cases = {
  '普通数值创建': { size: 4096, run: numericCreate },
  '普通数值热读取': {
    size: 262144,
    run: (api, n) => hotRead(api, n, false, false),
  },
  '对象节点热读取': {
    size: 262144,
    run: (api, n) => hotRead(api, n, true, false),
  },
  '对象热 val(state) 读取': {
    size: 262144,
    run: (api, n) => hotRead(api, n, true, true),
  },
  '值 set-flush-read': { size: 2048, run: (api, n) => writes(api, n, false) },
  '函数 set-flush-read': { size: 2048, run: (api, n) => writes(api, n, true) },
  '声明并首读两层派生': { size: 256, run: declareRead },
  '未消费复杂更新的 set-flush': { size: 512, run: unread },
  '来源失效读取与本地覆盖恢复': { size: 512, run: measureOverrideRecovery },
  '已完成值的 slice': { size: 4096, run: sliceCompletedValue },
}

/**
 * 汇总同一操作的多轮实际耗时，保留全部样本以及中位数和波动范围。
 * @param samples - 同一场景各轮耗时（毫秒）
 * @returns 原始样本与分布统计
 */
function summarize(samples) {
  const sorted = samples.toSorted((a, b) => a - b)
  return {
    samples,
    medianMs: sorted[Math.floor(sorted.length / 2)],
    minMs: sorted[0],
    maxMs: sorted.at(-1),
  }
}

/**
 * 以相同调用形式接入当前 State 和原生信号。差异只在各自公开创建、读取和派生能力。
 */
const variants = {
  uikit: {
    createState,
    val,
    slice,
    mapState: (base, map) => createState(() => map(val(base))),
    createRoot,
    flush,
    native: false,
  },
  native: {
    createState(initialValue) {
      const [read, set] = createSignal(initialValue)
      return { accessor: read, set }
    },
    val: node => node.accessor(),
    slice: node => resolveSolidValue(node.accessor),
    mapState: (base, map) => ({
      accessor: createMemo(() => map(base.accessor())),
    }),
    createRoot,
    flush,
    native: true,
  },
}
const keys = Object.keys(variants)
const sources = Object.fromEntries(
  globSync('src/foundation/createState/**/*.ts', {
    cwd: root,
    exclude: ['**/*.test.ts', '**/test/**'],
  }).map(path => [
    path.replaceAll('\\', '/'),
    createHash('sha256')
      .update(readFileSync(resolve(root, path)))
      .digest('hex'),
  ]),
)
const started = performance.now()
/** 本次采样前的源码身份，不与结束时的其它编辑混用。 */
const identity = capturePerformanceIdentity([
  'src/foundation/createState/tools/createState.ts',
  'src/foundation/createState/tools/val.ts',
  'src/foundation/createState/test/State与Solid原生性能对比.test.ts',
  'vitest.performance.config.ts',
])
const results: unknown[] = []

/**
 * 批量执行同一场景；准备耗时只在未读更新场景单独报告，不与 set+flush 混合。
 * @param spec - 场景及批次设置
 * @param api - 被测实现
 * @param count - 场景重复次数
 * @returns 累计执行耗时与准备耗时
 */
async function batch(spec, api, count) {
  let ms = 0,
    setupMs = 0
  for (let i = 0; i < count; i++) {
    const result = await spec.run(api, spec.size)
    ms += result.ms
    setupMs += result.setupMs ?? 0
  }
  return { ms, setupMs }
}

for (const [name, spec] of Object.entries(cases))
  test(
    name,
    async () => {
      assert.equal(
        DEV,
        undefined,
        '性能配置必须使用双方共享的 Solid 生产运行时',
      )
      const verification: Record<string, unknown> = {}
      for (const key of keys)
        verification[key] = await spec.run(variants[key], spec.size)
      if (verificationOnly) {
        results.push({ name, verification })
        return
      }
      const probes: number[] = []
      for (const key of keys) {
        await batch(spec, variants[key], 3)
        const samples: number[] = []
        for (let i = 0; i < 3; i++)
          samples.push((await batch(spec, variants[key], 1)).ms)
        probes.push(summarize(samples).medianMs)
      }
      let batches = Math.max(
        1,
        Math.ceil(calibrationTargetMs / Math.min(...probes)),
      )
      const calibration: number[] = []
      for (const key of keys)
        calibration.push((await batch(spec, variants[key], batches)).ms)
      batches = Math.max(
        1,
        Math.ceil((batches * calibrationTargetMs) / Math.min(...calibration)),
      )
      const samples = Object.fromEntries(keys.map(key => [key, [] as number[]]))
      const setup = Object.fromEntries(keys.map(key => [key, [] as number[]]))
      for (let round = 0; round < rounds; round++)
        for (let offset = 0; offset < keys.length; offset++) {
          const key = keys[(round + offset) % keys.length]
          global.gc!()
          const result = await batch(spec, variants[key], batches)
          samples[key].push(result.ms)
          setup[key].push(result.setupMs)
          await new Promise(resolve => setImmediate(resolve))
        }
      const timing = Object.fromEntries(
        keys.map(key => [key, summarize(samples[key])]),
      )
      results.push({
        name,
        size: spec.size,
        batches,
        operations: spec.size * batches,
        verification,
        timing,
        equivalentWork:
          name !== '未消费复杂更新的 set-flush' &&
          name !== '来源失效读取与本地覆盖恢复',
        ...(name === '未消费复杂更新的 set-flush'
          ? {
              setup: Object.fromEntries(
                keys.map(key => [key, summarize(setup[key])]),
              ),
            }
          : {}),
      })
      console.log(
        `${name}：UIKit ${timing.uikit.medianMs.toFixed(1)}ms；Solid ${timing.native.medianMs.toFixed(1)}ms；${spec.size * batches} 次操作`,
      )
    },
    180000,
  )

afterAll(() => {
  const report = {
    mode: verificationOnly ? '仅行为验证' : '行为验证与性能采样',
    elapsedMs: performance.now() - started,
    environment: {
      bun: process.versions.bun,
      nodeCompatibility: process.version,
      runtimeExecutable: process.execPath,
      explicitGcAvailable: typeof global.gc === 'function',
      solid: JSON.parse(
        readFileSync(
          resolve(root, 'node_modules/solid-js/package.json'),
          'utf8',
        ),
      ).version,
      nodeEnv: process.env.NODE_ENV,
      solidDevelopment: DEV !== undefined,
      platform: platform(),
      release: release(),
      cpu: cpus()[0].model,
      logicalCpus: cpus().length,
    },
    method: {
      rounds,
      calibrationTargetMs,
      conditions: ['browser', 'production'],
      gc: '每轮计时外显式GC',
      timing:
        '每批操作区间之和；未读更新另列setup；不同场景不可相加或按层数拆分',
    },
    sources,
    completedCases: results.length,
    expectedCases: Object.keys(cases).length,
    correctness: { status: results.length === Object.keys(cases).length ? 'passed' : 'failed' },
    performance: { acceptance: 'unassessed', reason: '本测试采集性能基线，没有统一耗时通过阈值。' },
    results,
  }
  const target = writePerformanceReport('State', report, identity)
  console.log(
    `性能报告：${target}；总耗时 ${(report.elapsedMs / 1000).toFixed(1)} 秒`,
  )
})
