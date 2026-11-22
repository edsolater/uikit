/**
 * UIKit 开发、测试与构建共用的源码路径映射。
 *
 * 统一定义源码根目录别名。
 *
 * 让不同运行入口对同一个源码引用使用相同的解析规则。
 */
import { fileURLToPath } from 'node:url'

/** 源码根目录的绝对路径映射，不依赖启动命令所在目录。 */
export const sourceAlias = {
  '@': fileURLToPath(new URL('./src', import.meta.url)),
}
