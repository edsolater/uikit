/**
 * 性能采样的普通 JSON 出口。
 *
 * 为 State、Piv 和 Table 记录同一套时间及源码身份，结果保存在仓库根 analysis。
 *
 * 大型 trace 与构建产物仍由各测试管理，本文件不参与场景调度或性能判定。
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** 统计文件与 src 位于同一仓库层级，和运行命令的当前目录无关。 */
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

/**
 * 在构建或采样开始前记录明确源码的身份，写报告时不重新读取已经变化的工作树。
 */
export function capturePerformanceIdentity(sourceFiles: string[]) {
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
  const changes = execFileSync('git', ['-c', 'core.quotepath=false', 'status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim()
  const hashes = Object.fromEntries(sourceFiles.map(file => [file,
    createHash('sha256').update(readFileSync(resolve(root, file))).digest('hex'),
  ]))
  return { commit, workingTreeDirty: changes.length > 0, changes: changes.split('\n').filter(Boolean), hashes }
}

/**
 * 写出带北京时间文件名的独立报告，不改变采样开始时已经取得的源码身份。
 */
export function writePerformanceReport(subject: string, data: object, identity: ReturnType<typeof capturePerformanceIdentity>) {
  const date = new Date()
  const localTime = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(date)
  const directory = resolve(root, 'analysis')
  const target = resolve(directory, localTime.replace(' ', '_').replaceAll(':', '-') + '_' + subject + '.json')
  const report = {
    ...data,
    metadata: { subject, createdAt: date.toISOString(), timeZone: 'Asia/Shanghai', localTime,
      source: identity },
  }
  mkdirSync(directory, { recursive: true })
  writeFileSync(target, JSON.stringify(report, null, 2), { flag: 'wx' })
  return target
}
