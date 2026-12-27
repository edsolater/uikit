/** 状态灯在可见说明旁显示一个可随状态变化的圆点。 */
import { state, val } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import {
  componentName,
  type StatusLightProps,
} from './StatusLight.prop'
import './StatusLight.style'

/** 用状态对应的颜色和可选光晕提示读者。状态的文字说明由调用方提供。 */
export const StatusLight = kit<StatusLightProps>(
  { name: componentName, componentDescription: '提示相邻状态' },
  // 按状态选择指示灯的颜色和光晕
  (props, { name }) => {
    /** 按状态选择颜色，并生成控制默认亮色与光晕的标记。 */
    const appearance = state(
    // 优先读取当前状态指定的颜色
    () => {
      const status = val(props.status)
      const colors = val(props.statusColor)
      const key = String(status)
      const mapped = colors && Object.hasOwn(colors, key) ? colors[key] : undefined
      /** 默认配色以布尔 true 为点亮状态。 */
      const on = status === true
      /** 没有自定义外观时，随布尔点亮状态显示光晕。 */
      const glow = mapped === undefined ? on : typeof mapped !== 'string' && mapped.glow === true
      return {
        color: typeof mapped === 'string' ? mapped : mapped?.color,
        on,
        glow,
      }
    })

    return (
      <Piv
        as="span"
        shadowProps={props}
        class={name}
        htmlProps={{
          'aria-hidden': 'true',
          'data-on': val(appearance.on) ? '' : undefined,
          'data-glow': val(appearance.glow) ? '' : undefined,
        }}
        style={{
          ...declareTokenStyles({
            lightOn: val(appearance.on) ? 1 : 0,
            lightGlow: val(appearance.glow) ? 1 : 0,
          }),
          color: appearance.color,
        }}
      />
    )
  },
)
