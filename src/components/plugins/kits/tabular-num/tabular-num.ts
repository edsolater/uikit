/**
 * tabularNum 让动态数字使用等宽数字。
 *
 * 能力：给 Piv 自动补充 `is:tabular-num` 功能类，并登记对应样式。
 *
 * 适用场景：计时器、计数器、价格、百分比、比分和实时数据这类会更新的数字。
 *
 * 示例：
 *
 * ```tsx
 * import { Piv, tabularNum } from '@edsolater/uikit'
 *
 * <Piv class="timer" use={tabularNum()}>
 *   {elapsedTime()}
 * </Piv>
 *
 * 业务层不应手写 `<Piv class="timer is:tabular-num">`；
 * Plugin 负责把语义能力翻译成真实 DOM class。
 * ```
 */
import { createInactivePlugin } from '../../tools/createInactivePlugin'
import './tabular-num.style'

/**
 * 配置等宽数字能力，由 Plugin 声明对应功能类。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const { plugin: letTabularNum } = tabularNum()
 * <Text use={letTabularNum}>123.45</Text>
 */
export const tabularNum = createInactivePlugin({
  name: 'tabular-num',
  pluginCore({ addProps }) {
    addProps({ class: 'is:tabular-num' })
    return {}
  },
})
