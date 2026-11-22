/**
 * State 性能测试的独立运行配置。
 *
 * 沿用项目的 Node 环境与路径解析，仅运行 TypeScript 性能文件，不需要 JSX 转换。
 *
 * 普通单测无需承担批量采样，显式命令才启用此配置和 GC。
 */
import { defineConfig } from 'vitest/config'
import base from './vitest.config'
import { compileBindThis } from './vite.shared'

export default defineConfig({
  ...base,
  plugins: [compileBindThis],
  resolve: { ...base.resolve, conditions: ['browser', 'production'] },
  ssr: {
    resolve: { conditions: ['browser', 'production'] },
    noExternal: ['solid-js', '@solidjs/web', '@solidjs/signals'],
  },
  define: { 'process.env.NODE_ENV': '"production"' },
  test: {
    ...base.test,
    include: [
      'src/foundation/createState/test/State与Solid原生性能对比.test.ts',
    ],
    exclude: [],
    fileParallelism: false,
    maxWorkers: 1,
    execArgv: ['--expose-gc'],
    env: { NODE_ENV: 'production' },
  },
})
