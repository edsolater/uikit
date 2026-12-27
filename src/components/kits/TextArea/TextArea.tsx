/**
 * TextArea 承载带原生字段身份的多行编辑。
 *
 * 持续消费文本、提示与禁用状态，并传回输入后的文字。
 *
 * 把字段编辑与上层标题、校验编排分开。
 */
import { val, withDefault } from '@/foundation'
import { kit } from '../../tools/kit'
import {
  componentName,
  type TextAreaProps,
} from './TextArea.prop'
import { Piv } from '../../Piv/Piv'
import { createFieldId } from '../Field/id'
import './TextArea.style'
import { configPlugin } from '../../plugins/tools/configPlugin'
import { typeable } from '../../plugins/kits/typeable/typeable'

/**
 * 带原生字段身份的多行编辑，保留受控值与表单校验。
 */
export const TextArea = kit<TextAreaProps>(
  {
    name: componentName,
    componentDescription: '编辑多行文字',
  },
  // 将多行输入框关联到表单字段
  (props, { name, addController }) => {
    const id = createFieldId(props)
    const { plugin: typeable_, controller: { focus, blur } } = configPlugin(typeable<HTMLTextAreaElement>, {
      onInput: text => val(props.onInput)?.(text),
    })
    addController({ focus, blur })
    return (
      <Piv
        as="textarea"
        shadowProps={props}
        class={name}
        id={id}
        use={typeable_}
        htmlProps={{
          name: props.name,
          /**
           * 读取文本框内容。value 为 undefined 时抛出 TypeError。
           * @returns 当前文本
           */
          get value() {
            const value = val(props.value)
            if (value === undefined) throw new TypeError('TextArea 缺少 value')
            return value
          },
          placeholder: props.placeholder,
          disabled: props.disabled,
          required: props.required,
          rows: withDefault(props.rows, 3),
        }}
      />
    )
  },
)
