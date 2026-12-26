/**
 * tabularNum 让动态数字使用等宽数字。
 *
 * 能力：给 Piv 自动补充 `is:tabular-num` 功能类，并登记对应样式。
 *
 * 适用场景：计时器、计数器、价格、百分比、比分和实时数据这类会更新的数字。
 *
 * 通过插件添加功能类，不用手写类名。
 */
import { createInactivePlugin } from '../../tools/createInactivePlugin'
import './tabular-num.style'

/**
 * 配置等宽数字能力，由 Plugin 声明对应功能类。
 * 命名与结果解构见 [Plugin 命名习惯](../../../../../docs/guide/Plugin命名习惯.md)。
 * @example
 * const { plugin: tabularNum_ } = configPlugin(tabularNum)
 * const view = <Text use={tabularNum_}>123.45</Text>
 */
export const tabularNum = createInactivePlugin({
  name: 'tabular-num',
  // 启用等宽数字
  pluginCore({ addProps }) {
    addProps({ class: 'is:tabular-num' })
    return {}
  },
})
