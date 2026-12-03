/**
 * CSSRoot 的编译与宿主提交入口。
 *
 * 隔离每次编译的规则容器，将完整 CSS 提交到宿主。
 *
 * 让回调改写本次规则时不污染登记来源或直接输入。
 */
import { registeredRules } from './rule-registry'
import { assert } from '@edsolater/fnkit'
import { rulesToStyleNodes } from './compiler/rules-to-style-nodes'
import { styleNodesToContentNodes } from './compiler/style-nodes-to-content-nodes/compilation'
import { contentNodesToCSSString } from './compiler/content-nodes-to-css-string'
import type { Rules } from './rule'

/**
 * 依次将源 Rules 建为样式节点、已编译内容节点和 CSS 字符串。
 */
export function compileRules(sourceRules: Rules): string {
  const styleNodes = rulesToStyleNodes(sourceRules)
  const snapshot = snapshotRules(sourceRules)
  const contentNodes = styleNodesToContentNodes(styleNodes, snapshot)
  return contentNodesToCSSString(contentNodes)
}

/**
 * 只复制规则容器和路径数组；业务对象保留身份，循环嵌套明确拒绝。
 */
function snapshotRules(source: Rules, visiting = new Set<Rules>()): Rules {
  assert(!visiting.has(source), 'Rules 内容存在递归引用，无法生成 CSS。')
  visiting.add(source)
  try {
    return source.map(([path, key, content]) => [
      path?.slice(),
      key,
      Array.isArray(content) ? snapshotRules(content, visiting) : content,
    ])
  } finally {
    visiting.delete(source)
  }
}

/** 宿主已有内容与上次提交结果。 */
interface MountedRules {
  prefix: string
  css: string
}

/** 样式提交选项；常规低层调用仍要求调用方提供宿主。 */
interface MountOptions {
  createHost?: boolean
}

/** 宿主提交状态；编译始终读取共享源账本。 */
class Root {
  private hosts = new WeakMap<HTMLStyleElement, MountedRules>()

  /**
   * 编译源账本快照，不提交 DOM。
   */
  compile(): string {
    return compileRules(registeredRules)
  }

  /**
   * 提交到 `style#css-root`；保留宿主前缀，失败或未变化时不改 DOM。
   */
  mount(options: MountOptions = {}): this {
    assert(typeof document !== 'undefined', '缺少浏览器文档，无法挂载样式')
    const occupied = document.getElementById('css-root')
    const host = document.querySelector<HTMLStyleElement>('style#css-root')
    assert(!occupied || occupied === host, '样式宿主 id="css-root" 已被非 style 元素占用')
    const sheet = host?.sheet
    assert(!host || !!sheet, '已有样式宿主缺少可用的样式表，无法提交 CSS')
    assert(host || options.createHost, '缺少样式挂载节点：<style id="css-root"></style>')
    const mounted = (host && this.hosts.get(host)) ?? {
      prefix: sheet ? Array.from(sheet.cssRules, rule => rule.cssText).join('\n') : '',
      css: '',
    }
    // 先编译成功，再创建文档级宿主；失败时不留下空节点或改写已有结果。
    const css = this.compile()
    const style = host ?? document.createElement('style')
    if (!host) {
      style.id = 'css-root'
      document.head.append(style)
    }
    if (css !== mounted.css)
      style.textContent = [mounted.prefix, css].filter(Boolean).join('\n')
    this.hosts.set(style, { prefix: mounted.prefix, css })
    return this
  }
}

const root = new Root()

/** 应用启动入口。 */
export const cssRoot = {
  /**
   * 提交已登记 Rules；createHost 允许编译成功后创建缺失的文档级宿主。
   */
  mount(options?: MountOptions) {
    root.mount(options)
    return this
  },
}

/**
 * 生成当前源账本的 CSS string，不写 DOM。
 */
export function compileCSS(): string {
  return root.compile()
}
