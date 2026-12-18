/**
 * Field 的字段关联示例。
 *
 * 给两个独立输入提供同名标题和各自的关联身份。
 *
 * 让使用者验证标题点击不会聚焦到另一项字段。
 */
import { Field, Flex, Input, Text } from '../../..'
/**
 * 展示两个同名字段各自独立的标题关联。
 * @returns 两组独立关联的字段
 * @example
 * <FieldAssociationExample /> // 同名标题各自指向对应控件
 */
export function FieldAssociationExample() {
  return (
    <Flex $col>
      <Text>点击任意“联系人”标题，会聚焦它对应的输入框。</Text>
      <Field label="联系人" tooltip="每项标题只关联自己的输入框。">
        <Input htmlProps={{ placeholder: '项目负责人' }} />
      </Field>
      <Field label="联系人">
        <Input htmlProps={{ placeholder: '独立审查者' }} />
      </Field>
    </Flex>
  )
}
