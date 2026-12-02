/**
 * 包发布入口。
 * 对外 API 先由所属目录出口收口，再从这里统一暴露。
 */
/// <reference path="./types/htmlElementViewTransition.d.ts" />
/// <reference path="./foundation/types/htmlPopover.d.ts" />

// 包根加载浏览器 Reset 与样式层顺序；页面主题由业务显式选择。
import './css/all-base.css'
import './components/plugins/is.style'

export * from './components'
export * from './foundation'
export * from './capabilities'
