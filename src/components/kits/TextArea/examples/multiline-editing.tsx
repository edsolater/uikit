/**
 * TextArea 的多行编辑示例。
 *
 * 通过 Field 关联标题，输入后显示当前字数。
 *
 * 让使用者验证控件值的持续更新和独立字段组织。
 */
import { Field, Flow, Text, TextArea } from '../../..'
import { createState } from '@/foundation'
import { derive } from '@/capabilities'
/**
 * 编辑多行内容并显示当前字数。
 */
export function MultilineEditingExample() {
  const text = createState('')
  return (
    <Flow $col>
      <Field label="检查依据">
        {id => (
          <TextArea
            id={id}
            value={text}
            placeholder="说明检查了什么，以及得到的结果。"
            onInput={value => {
              text.set(value)
            }}
          />
        )}
      </Field>
      <Text>{derive(text, value => '已输入 ' + value.length + ' 个字符')}</Text>
    </Flow>
  )
}
