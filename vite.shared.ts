/**
 * UIKit 开发、测试与构建共用的源码配置。
 *
 * 统一定义源码根目录别名与方法装饰器转换。
 *
 * 让不同运行入口对同一个源码引用使用相同的解析规则。
 */
import { fileURLToPath } from 'node:url'
import { transform } from 'esbuild'
import type { Plugin } from 'vite'

/** 源码根目录的绝对路径映射，不依赖启动命令所在目录。 */
export const sourceAlias = {
  '@': fileURLToPath(new URL('./src', import.meta.url)),
}

/**
 * 将使用 @bindThis 的方法编译为实例初始化代码，其余模块沿用 Vite 的转换流程。
 */
export const compileBindThis: Plugin = {
  name: 'uikit-bind-this',
  enforce: 'pre',
  transform: {
    filter: { id: /\.tsx?$/, code: /@bindThis\b/ },
    handler(code, id) {
      return transform(code, {
        loader: id.endsWith('.tsx') ? 'tsx' : 'ts',
        jsx: 'preserve',
        target: 'esnext',
        supported: { decorators: false },
        tsconfigRaw: { compilerOptions: { verbatimModuleSyntax: true } },
        sourcefile: id,
        sourcemap: true,
      })
    },
  },
}
