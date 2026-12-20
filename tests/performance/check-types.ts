/**
 * Piv 与 Table 专项的类型检查入口。
 *
 * 每次从当前源码生成独立的声明目录，使用专项自己的严格配置检查驱动与页面。
 *
 * 源码从单文件迁入同名目录后，旧声明不能继续遮蔽新入口。
 */
import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const suite = process.argv[2]
const base = resolve('agents/run')
await mkdir(base, { recursive: true })
const directory = await mkdtemp(resolve(base, suite + '-types-'))
const config = resolve(directory, 'tsconfig.json')
await writeFile(config, JSON.stringify({
  extends: resolve('tests/performance', suite, 'tsconfig.json'),
  files: [fileURLToPath(import.meta.url)],
  compilerOptions: { paths: { '@/*': ['./types/*'] } },
}))
execFileSync(process.execPath, ['run', 'tsc', '-p', 'tsconfig.build.json', '--outDir', resolve(directory, 'types')], { stdio: 'inherit' })
execFileSync(process.execPath, ['run', 'tsc', '-p', config], { stdio: 'inherit' })
