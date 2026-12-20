/**
 * Table 帧分析器的独立自测配置。
 *
 * 运行时间线判定和可见轨道采样自测，不启动浏览器或加载组件转换。
 *
 * 使正式浏览器验收之前能先拒绝测量器自身的错误。
 */
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { environment: 'node', include: ['tests/performance/table/*.test.ts'] },
})
