/** 配置 UIKit 的 SolidJS 库构建、模块保留与 CSS 发布。 */
import { defineConfig } from 'vite'
import { libInjectCss } from 'vite-plugin-lib-inject-css'
import solid from '@solidjs/vite-plugin'
import { cpSync } from 'node:fs'
import { resolve } from 'node:path'
import { sourceAlias } from './vite.shared'

// 排除打包的第三方库
const externalDependencies = ['solid-js', '@solidjs/web', '@edsolater/fnkit', 'dockview']

/** 判断一个 import path 是否指向指定的第三方包。 */
function isDependency(targetPackageName: string, importPath: string): boolean {
  return (
    importPath === targetPackageName ||
    importPath.startsWith(`${targetPackageName}/`)
  )
}

/** 把可直接引用的 CSS 文件复制到发布目录，保持包内路径稳定。 */
function copyCss() {
  const sourceDir = resolve('src/css')
  const targetDir = resolve('dist/css')

  return {
    name: 'copy-css',
    /** 在 JS 构建结束后复制仍需独立发布的 CSS。 */
    closeBundle() {
      cpSync(sourceDir, targetDir, { recursive: true })
    },
  }
}

export default defineConfig({
  resolve: { alias: sourceAlias },
  server: {
    watch: {
      // Agent 临时产物不参与开发文件监听。
      ignored: ['**/agents/run/**'],
    },
  },
  /**
   * 日常示例关闭 Solid 默认的逐节点性能轨迹。
   * 大表滚动会产生密集的响应式更新；轨迹记录和垃圾回收的额外开销会引入卡顿，掩盖组件本身的性能。
   * 此处只关闭性能时间线，不关闭响应式边界诊断；专项分析时可将 performanceTracks 设为 true。
   */
  plugins: [solid({ performanceTracks: false }), libInjectCss(), copyCss()],
  build: {
    target: 'esnext',
    emptyOutDir: true,
    minify: false,
    sourcemap: true,
    reportCompressedSize: false,
    cssCodeSplit: true,
    lib: {
      entry: {
        'index': 'src/index.ts',
        'style-system/index': 'src/style-system/index.ts',
      },
      formats: ['es'],
    },
    rollupOptions: {
      // 当前库只把显式声明的外部依赖排除出 bundle，其余 src 内部模块都保留在产物里。
      /** 只把已经声明的第三方依赖排除出库产物。 */
      external(importPath: string) {
        return externalDependencies.some(externalDependence =>
          isDependency(externalDependence, importPath),
        )
      },
      output: {
        preserveModules: true,
        preserveModulesRoot: 'src',
        entryFileNames: '[name].js',
        assetFileNames: 'assets/[name][extname]',
      },
    },
  },
})
