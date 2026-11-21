/**
 * 包发布入口。
 * 对外 API 先由所属目录出口收口，再从这里统一暴露。
 */
/// <reference path="./types/htmlElementViewTransition.d.ts" />
/// <reference path="./foundation/types/htmlPopover.d.ts" />

// 只要使用项目的本体，它就会引用CSS。也就是说，如果要单独使用，请使用这包下面的单独的CSS。
import './css/all-base.css'
import './style-system/pieces/native-controls.style'
import './style-system/pieces/document.style'
import './components/plugins/is.style'

export * from './components'
export * from './foundation'
export * from './capabilities'
