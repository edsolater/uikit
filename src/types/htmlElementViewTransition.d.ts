/**
 * 补齐 Chrome 已支持但 TypeScript DOM 标准库尚未收录的 element-scoped view transition 类型。
 * 当前只补到 HTMLElement，上层具体元素类型会自动继承这个能力。
 */
type HTMLElementStartViewTransitionOptions =
  ViewTransitionUpdateCallback | StartViewTransitionOptions

declare global {
  interface HTMLElement {
    /**
     * 启动元素视图过渡。
     * @param options - 更新操作和过渡设置
     * @returns 本次过渡的控制对象
     */
    startViewTransition(
      options?: HTMLElementStartViewTransitionOptions,
    ): ViewTransition
  }
}

export {}
