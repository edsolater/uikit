/** 从已提交源码重建本次对照基线；只导出 Git 内容，不切换分支、不修改生产文件或历史。 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const commit = '865fb41d'
const destination = path.join(root, 'agents/run/controller-performance/baseline-' + commit)
if (existsSync(path.join(destination, 'src'))) throw Error('冻结源码已存在，请直接运行对照，不覆盖既有基线')
await mkdir(destination, { recursive: true })
const archive = path.join(destination, 'source.zip')
await writeFile(archive, execFileSync('git', ['-c', 'core.autocrlf=false', 'archive', '--format=zip', commit, 'src'], { cwd: root, maxBuffer: 64 * 1024 * 1024 }))
// 当前 Windows tar 实测不能完整读取 Git 归档的中文路径；系统 ZIP 解压保留真实文件名。
const command = `Expand-Archive -LiteralPath '${archive.replaceAll("'", "''")}' -DestinationPath '${destination.replaceAll("'", "''")}'`
execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(command, 'utf16le').toString('base64')], { cwd: root, windowsHide: true })
const files = ['src/components/tools/propDefinition.ts', 'src/components/tools/prepareComponentProps.ts',
  'src/components/tools/kit.ts', 'src/components/tools/controllerRegistry.ts', 'src/components/tools/propsDeclaration/shadowProps.ts']
const hashes = Object.fromEntries(await Promise.all(files.map(async file =>
  [file, createHash('sha256').update(await readFile(path.join(destination, file))).digest('hex')],
)))
await writeFile(path.join(destination, 'source.json'), JSON.stringify({ commit, frozenAt: new Date().toISOString(), hashes }, null, 2))
console.log('已导出Controller基线', destination)
