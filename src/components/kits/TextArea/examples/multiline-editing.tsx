/**
 * TextArea 的多行编辑示例。
 *
 * 通过 Field 关联标题，输入后显示当前字数。
 *
 * 让使用者验证控件值的持续更新和独立字段组织。
 */
import { Field, Flex, Text, TextArea } from '../../..'
import { createState, val } from '@/foundation'
/**
 * 编辑多行内容并显示当前字数。
 * @returns 带字数提示的编辑区
 * @example
 * <MultilineEditingExample /> // 输入后更新字数
 */
export function MultilineEditingExample() {
  const text = createState('')
  return (
    <Flex $col>
      <Field label="检查依据">
        <TextArea
          value={text}
          placeholder="说明检查了什么，以及得到的结果。"
          onInput={text.set}
        />
      </Field>
      <Text>{`已输入 ${val(text).length} 个字符`}</Text>
    </Flex>
  )
}
