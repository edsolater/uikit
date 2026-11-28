/**
 * Table 帧分析器的独立自测配置。
 *
 * 仅运行纯时间线判定，不启动浏览器或加载组件转换。
 *
 * 使正式浏览器验收之前能先拒绝测量器自身的错误。
 */
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { environment: 'node', include: ['tests/performance/table/trace.test.ts'] },
})
