/**
 * Input 的本地 Example。
 * 它只服务本地 HTML 验证，不参与组件库正式导出。
 */
import { Input } from '../Input'
import { Card } from '../../Card/Card'
import { Content } from '../../Content/Content'
import { Flex } from '../../Flex/Flex'
import { Field } from '../../Field/Field'
import { Text } from '../../Text/Text'
import { ComponentIdentityMarker } from '../../../tools/ComponentIdentityMarker/ComponentIdentityMarker'
import './basic-usage.style'

export function BasicUsageExample() {
  return (
    <ComponentIdentityMarker componentName="InputBasicUsageExample" componentDescription="比较普通与错误输入字段">
      <Card class="example-card">
        <Content>
          <div class="example-card-head">
            <span>Component</span>
            <h2>Input</h2>
          </div>
          <p>
            Input 承载一个单行可编辑值；字段名、说明和错误文案放到更上层组件。
          </p>
          <Flex $col>
            <Input
              type="color"
              htmlProps={{ 'aria-label': '示例颜色', 'value': '#496a91' }}
            />
            <Field id="default-input" label="普通字段">
              <Text id="default-input-description" tone="hint">用于承载一个单行可编辑值。</Text>
              <Input
                htmlProps={{ placeholder: '默认输入框', value: '默认输入值', 'aria-describedby': 'default-input-description' }}
              />
            </Field>
            <Field id="invalid-input" label="错误字段">
              <Text id="invalid-input-description" tone="hint">当前值无法通过校验时，由上层 Field 组合展示说明。</Text>
              <Input
                invalid
                htmlProps={{ placeholder: '无效输入框', value: 'invalid value', 'aria-describedby': 'invalid-input-description', 'aria-errormessage': 'invalid-input-error' }}
              />
              <Text id="invalid-input-error" class="input-example-error" $small>请输入合法值。</Text>
            </Field>
          </Flex>
        </Content>
      </Card>
    </ComponentIdentityMarker>
  )
}
