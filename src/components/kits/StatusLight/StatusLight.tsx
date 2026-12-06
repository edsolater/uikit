/** 状态灯在可见说明旁显示一个可随状态变化的圆点。 */
import { createMemo, val } from '@/foundation'
import { Piv } from '../../Piv/Piv'
import { kit } from '../../tools/kit'
import {
  componentName,
  statusLightPropDefinition,
  type StatusLightController,
  type StatusLightProps,
} from './StatusLight.prop'
import './StatusLight.style'

/** 用状态对应的颜色和可选光晕提示读者。状态的文字说明由调用方提供。 */
export const StatusLight = kit<StatusLightProps, StatusLightController, typeof statusLightPropDefinition>(
  { name: componentName, componentDescription: '提示相邻状态', propDefinition: statusLightPropDefinition },
  (props, { name }) => {
    const appearance = createMemo(() => {
      const status = val(props.status)
      const colors = val(props.statusColor)
      const key = String(status)
      const mapped = colors && Object.hasOwn(colors, key) ? colors[key] : undefined
      return {
        on: status === true,
        color: typeof mapped === 'string' ? mapped : mapped?.color,
        glow: mapped === undefined ? status === true : typeof mapped !== 'string' && mapped.glow === true,
      }
    })

    return (
      <Piv
        as="span"
        shadowProps={props}
        class={name}
        htmlProps={{
          'aria-hidden': 'true',
          'data-on': appearance().on ? '' : undefined,
          'data-glow': appearance().glow ? '' : undefined,
        }}
        style={{ color: appearance().color }}
      />
    )
  },
)
