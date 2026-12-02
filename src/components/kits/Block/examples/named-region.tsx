/**
 * 具名编辑区域的子结构示例。
 *
 * 让同一个 Block 根承载标题、说明和输入字段。
 *
 * 使用 section 表达区域语义，Block 负责裁切标题触及首边缘的外边距。
 */
import { Field } from '../../Field/Field'
import { Heading } from '../../Heading/Heading'
import { Input } from '../../Input/Input'
import { Block } from '../Block'

/**
 * 用一个真实的具名 section 组织编辑内容。
 */
export function NamedRegionExample() {
  return (
    <Block as="section" label="研究备注编辑区域">
      <Heading level={3} description="记录观察结果，稍后可补充证据。">研究备注</Heading>
      <Field label="观察">
        {id => <Input id={id} htmlProps={{ placeholder: '例如：晚间流量下降' }} />}
      </Field>
    </Block>
  )
}
