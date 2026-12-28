/**
 * Capabilities 的公开入口。
 *
 * 汇总浏览器交互、状态操作、引用管理和尺寸记忆等能力。
 *
 * 组件与应用共用这些入口，尚未实现的能力在导出处标明。
 * 目录入口见 ./SPEC.md。
 * 命名规则见 ./naming.md。
 * 写法约定见 ./writing.md。
 */
export { useDocumentTitle } from './browser/document' // Document 领域的浏览器标题同步 hook
export { useDocumentVisibility } from './browser/document' // Document 领域的 Page Visibility 状态
export { documentVisibility } from './browser/document' // 非组件消费者共用原生文档可见性
export { useDocumentFocus } from './browser/document' // Document 领域的浏览器焦点状态
export * from './value-state/collection' // createCollection 是预留入口，调用时会抛错
export * from './value-state/count' // ValueState 领域的计数状态 hook
export * from './value-state/ident' // ValueState 领域的标识符状态 hook
export * from './value-state/matcher' // ValueState 领域的匹配状态 hook
export * from './value-state/toggle' // ValueState 领域的布尔切换状态 hook
export * from './browser/element/attribute-marker/create' // Element 领域的 attribute marker primitive
export * from './createDomRef' // DOM 领域的元素引用 hook
export * from './createRef' // 组件公开对象的引用接收与释放
export * from './browser/window/animation-frame' // Browser 领域的 animation frame 调度 primitive
export * from './browser/dom/registration' // DOM 领域的全局节点注册 / 卸载 primitive
export * from './useUIThemeMode' // UI 领域的全局 light / dark / system 主题模式 hook
export * from './snapshots' // State 领域的树形状态快照读取
export { type WebMCPTool, useWebMCP } from './browser/document' // WebMCP 领域的组件工具注册与作用域清理

export * from './sizeMemory' // 按稳定身份记忆实测尺寸
