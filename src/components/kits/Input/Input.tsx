/**
 * Input 是承载单行可编辑值的基础控件。
 *
 * 呈现输入值和字段状态，保留默认视觉形态及原生编辑行为。
 *
 * 将字段编辑与上层标题、说明、错误提示和布局分开。
 *
 * 组件选择规则见 [Input 设计规格](./Input.spec.md)。
 * 稳定语义见 [Input 基础组件 Guide](../../../../docs/guide/Input基础组件.md)。
 */
import { kit } from '../../tools/kit'
import { configPlugin } from '../../plugins/tools/configPlugin'
import { focusable } from '../../plugins/kits/focusable/focusable'
import {
  componentName,
  type InputProps,
} from './Input.prop'
import { Piv } from '../../Piv/Piv'
import { createStatusPropsParser } from '../utils/parseStatusProps'
import './Input.style'
import { createFieldId } from '../Field/id'
import { check, val, withDefault } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { createInputValidity } from './validity'

/**
 * 把 invalid Source 接到 aria-invalid，不改写用户输入值。
 */
const parseInputStatusProps = createStatusPropsParser({
  candidates: ['invalid'],
  // 标记输入内容是否无效
  effect: ({ invalid }) => ({
    htmlProps: {
      'aria-invalid': invalid,
    },
  }),
})

/**
 * 编辑单行内容并呈现字段有效性，保持输入值与状态来源持续更新。
 */
export const Input = kit<InputProps>(
  {
    name: componentName,
    componentDescription: '编辑单行内容',
  },
  // 绑定输入值、字段标识和校验状态
  (props, { name, addController }) => {
    // 取得表单关联标识，并把校验结果接为 invalid 来源。
    const id = createFieldId(props)
    const validity = createInputValidity(props)
    const { statusSources, effectResult: statusEffectResultProps, controller } =
      parseInputStatusProps({
        invalid: check(validity.isValid, false),
      })
    addController(controller)
    const { plugin: focusable_, controller: { focus, blur } } = configPlugin(focusable, { $headless: true })
    addController({ focus, blur })

    // 剩余声明与状态产物交给输入节点，原生编辑选项在这里确定。
    return (
      <Piv
        as="input"
        use={focusable_}
        shadowProps={[props, ...statusEffectResultProps]}
        class={name}
        style={declareTokenStyles({
          invalid: val(statusSources.invalid) ? 1 : 0,
        })}
        id={id}
        htmlProps={{
          type: withDefault(props.type, 'text'),
          autocorrect: 'off',
          spellcheck: 'false',
          autocomplete: 'off',
          autocapitalize: 'none',
        }}
      />
    )
  },
)
