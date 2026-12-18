/**
 * Button 的本地 Example。
 * 它只服务本地 HTML 验证，不参与组件库正式导出。
 */
import { Button } from '../Button'
import type { ButtonController } from '../Button.prop'
import { createRef } from '@/capabilities/createRef'
import { createDomRef } from '@/capabilities/createDomRef'
import { Card } from '../../Card/Card'
import { Content } from '../../Content/Content'
import { ComponentIdentityMarkerStructureViewTrigger } from '../../../tools/kit/ComponentIdentityMarker/ComponentIdentityMarkerStructureViewTrigger'
import { Text } from '../../Text/Text'
import { Heading } from '../../Heading/Heading'

/**
 * 展示按钮外观和状态切换。
 * @returns 可交互的按钮示例
 * @example
 * <AppearanceAndStateExample /> // 对照加载和禁用状态
 */
export function AppearanceAndStateExample() {
  const [button, receiveButton] = createRef<ButtonController>()
  /** 只列出初始声明 loading 的参与者，业务状态按钮不属于输入干预组。 */
  const inputControlledButtons = [button]
  /** 由组件业务能力控制 loading 的实例。 */
  const [statusButton, receiveStatusButton] = createRef<ButtonController>()
  const [buttonElement, receiveButtonElement] =
    createDomRef<HTMLButtonElement>()
  return (
    <>
      <Card class="example-card">
        <Content label="按钮外观与状态示例">
          <div class="example-card-head">
            <Text label="类别">Component</Text>
            <Heading label="标题">
              Button
            </Heading>
          </div>
          <Text label="描述">
            填充和轮廓按钮按尺寸提供留白。无边界按钮的内外边距和最小高度由页面布局决定。
          </Text>

          <div class="button-row">
            <Button ref={receiveStatusButton}>业务状态按钮</Button>
            <Button loading={false} ref={receiveButton} domRef={receiveButtonElement}>
              输入受控的按钮
            </Button>
            <Button
              onClick={() => {
                button.props?.('loading').set(true)
              }}
            >
              通过输入干预加载
            </Button>
            <Button
              onClick={() => {
                statusButton.setStatus?.('loading', true)
              }}
            >
              通过按钮能力加载
            </Button>
            <Button
              onClick={() => {
                statusButton.setStatus?.('loading', false)
              }}
            >
              通过按钮能力结束加载
            </Button>
            <Button onClick={() => buttonElement.focus?.()}>聚焦此按钮</Button>
            <Button
              onClick={() => {
                inputControlledButtons.forEach(controller => controller.props?.('loading').set(true))
              }}
            >
              输入受控按钮组加载
            </Button>
            <Button
              onClick={() => {
                inputControlledButtons.forEach(controller => controller.props?.('loading').set(false))
              }}
            >
              结束输入受控按钮组加载
            </Button>
          </div>

          <div class="button-example-grid">
            <Text class="button-example-head" label="列标题">
              类型
            </Text>
            <Text class="button-example-head" label="列标题">
              默认
            </Text>
            <Text class="button-example-head" label="列标题">
              悬停体验
            </Text>
            <Text class="button-example-head" label="列标题">
              按下体验
            </Text>
            <Text class="button-example-head" label="列标题">
              流程
            </Text>

            <Text class="button-example-label" label="行标题">
              普通
            </Text>
            <div>
              <Button>Default</Button>
            </div>
            <div>
              <Button>Default</Button>
            </div>
            <div>
              <Button>Default</Button>
            </div>
            <div class="button-row">
              <Button loading>Loading</Button>
              <Button disabled>Disabled</Button>
            </div>

            <Text class="button-example-label" label="行标题">
              filled 外观
            </Text>
            <div>
              <Button filled>Filled</Button>
            </div>
            <div>
              <Button filled>Filled</Button>
            </div>
            <div>
              <Button filled>Filled</Button>
            </div>
            <div class="button-row">
              <Button filled loading>
                Loading
              </Button>
              <Button filled disabled>
                Disabled
              </Button>
            </div>

            <Text class="button-example-label" label="行标题">
              较强强调
            </Text>
            <div>
              <Button strong filled>
                强调
              </Button>
            </div>
            <div>
              <Button strong filled>
                强调
              </Button>
            </div>
            <div>
              <Button strong filled>
                强调
              </Button>
            </div>
            <div class="button-row">
              <Button strong filled loading>
                处理中
              </Button>
              <Button strong filled disabled>
                禁用
              </Button>
            </div>

            <Text class="button-example-label" label="行标题">
              危险
            </Text>
            <div>
              <Button danger filled>
                Danger
              </Button>
            </div>
            <div>
              <Button danger filled>
                Danger
              </Button>
            </div>
            <div>
              <Button danger filled>
                Danger
              </Button>
            </div>
            <div class="button-row">
              <Button danger filled loading>
                Loading
              </Button>
              <Button danger filled disabled>
                Disabled
              </Button>
            </div>

            <Text class="button-example-label" label="行标题">
              plain 外观
            </Text>
            <div>
              <Button plain>Plain</Button>
            </div>
            <div>
              <Button plain>Plain</Button>
            </div>
            <div>
              <Button plain>Plain</Button>
            </div>
            <div class="button-row">
              <Button plain danger>
                移除
              </Button>
              <Button plain loading>
                Loading
              </Button>
              <Button plain disabled>
                Disabled
              </Button>
            </div>
          </div>

          <div class="button-size-stack">
            <Text class="button-example-label" label="分组标题">
              尺寸
            </Text>
            <div class="button-row">
              <Button small>Small</Button>
              <Button>Medium</Button>
              <Button large>Large</Button>
              <Button xlarge>XLarge</Button>
            </div>
            <div class="button-row">
              <Button small filled>
                Small
              </Button>
              <Button filled>Medium</Button>
              <Button large filled>
                Large
              </Button>
              <Button xlarge filled>
                XLarge
              </Button>
            </div>
            <div class="button-row">
              <Button small plain>Small</Button>
              <Button plain>Medium</Button>
              <Button large plain>Large</Button>
              <Button xlarge plain>XLarge</Button>
            </div>
          </div>
        </Content>
      </Card>
      <ComponentIdentityMarkerStructureViewTrigger />
    </>
  )
}
