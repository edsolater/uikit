/**
 * 手动交付异步请求的 State 示例。
 *
 * 展示同一读取链在等待、完成和失败时的界面。
 *
 * 两个按钮控制请求结局，便于观察 Loading 与 Errored 的分工。
 */
import { createState, val, Loading, Errored } from '@/foundation'

/**
 * 渲染可手动完成或拒绝的请求，并展示响应式读取结果。
 */
export function AsyncStateExample() {
  /** 由两个按钮结算的请求，以及对应的完成与拒绝入口。 */
  const request = Promise.withResolvers<string>()

  /** 从请求读取的消息状态，由页面的等待和错误边界消费。 */
  const message = createState(request.promise)

  return (
    <section aria-label="异步状态">
      <h2>异步状态</h2>
      <p>选择请求结果，观察等待、完成和失败。</p>
      <button onClick={() => request.resolve('请求已完成')}>完成请求</button>
      <button onClick={() => request.reject(new Error('请求失败'))}>
        拒绝请求
      </button>
      <Errored fallback={error => <p role="alert">失败：{String(error())}</p>}>
        <Loading fallback={<p role="status">等待请求</p>}>
          <p data-result>结果：{val(message)}</p>
        </Loading>
      </Errored>
    </section>
  )
}
