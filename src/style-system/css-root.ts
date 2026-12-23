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
import { prepareCommit, type InlineFields } from './style-commit'

/**
 * 依次将源 Rules 建为样式节点、已编译内容节点和 CSS 字符串。
 * @param sourceRules - 本次提交的规则
 * @returns 编译得到的 CSS 文本
 */
export function compileRules(sourceRules: Rules): string {
  return contentNodesToCSSString(compileRuleNodes(sourceRules).nodes)
}

/** 挂载和实例样式共用同一次编译；全部准备成功后才允许交接。 */
export function prepareStyleApplication(sourceRules: Rules, fields?: InlineFields) {
  const { nodes, snapshot } = compileRuleNodes(sourceRules)
  const commit = prepareCommit(snapshot, nodes, document, fields)
  return { css: contentNodesToCSSString(nodes), commit }
}

function compileRuleNodes(sourceRules: Rules) {
  const styleNodes = rulesToStyleNodes(sourceRules)
  const snapshot = snapshotRules(sourceRules)
  return { nodes: styleNodesToContentNodes(styleNodes, snapshot), snapshot }
}

/**
 * 只复制规则容器和路径数组；业务对象保留身份，循环嵌套明确拒绝。
 * @param source - 要保存的规则树
 * @param visiting - 当前递归路径上的容器
 * @returns 可独立修改容器的规则快照
 * @example
 * snapshotRules(source, visiting) // 副本保留业务对象引用
 */
function snapshotRules(source: Rules, visiting = new Set<Rules>()): Rules {
  assert(!visiting.has(source), 'Rules 内容存在递归引用，无法生成 CSS。')
  visiting.add(source)
  try {
    return source.map(
    // 复制条件路径并递归保存嵌套规则
    ([path, key, content]) => [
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
  private releases = new WeakMap<Document, () => void>()

  /**
   * 把已登记的规则编译成 CSS，不写入页面。
   * @returns 本次编译生成的 CSS 文本
   */
  compile(): string {
    return compileRules(registeredRules)
  }

  /**
   * 提交到 `style#css-root`；保留宿主前缀，失败或未变化时不改 DOM。
   * @param options - 缺少 style#css-root 时默认报错，设 createHost 为 true 可自动创建
   * @returns 当前样式根，可继续操作
   * @example
   * root.mount({ createHost: true }) // 缺少 style#css-root 时，编译成功后再创建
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
    const application = prepareStyleApplication(registeredRules)
    const css = application.css
    const style = host ?? document.createElement('style')
    if (!host) {
      style.id = 'css-root'
      document.head.append(style)
    }
    if (css !== mounted.css)
      style.textContent = [mounted.prefix, css].filter(Boolean).join('\n')
    this.hosts.set(style, { prefix: mounted.prefix, css })
    const release = application.commit(this.releases.get(document))
    if (release) this.releases.set(document, release)
    else this.releases.delete(document)
    return this
  }
}

const root = new Root()

/** 应用启动入口。 */
export const cssRoot = {
  /**
   * 把已登记的规则写入页面。
   * @param options - 开启 createHost 后，编译成功时可创建缺失的样式元素
   * @returns 当前对象，可继续链式调用
   */
  mount(options?: MountOptions) {
    root.mount(options)
    return this
  },
}

/**
 * 把当前登记的规则编译成 CSS，不改动页面。
 * @returns 完整的 CSS 文本
 */
export function compileCSS(): string {
  return root.compile()
}
