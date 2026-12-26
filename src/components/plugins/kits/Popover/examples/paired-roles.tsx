/**
 * Popover 能力的本地示例。
 *
 * 使用按钮和内容卡片展示双角色调用，不增加浮层组件外壳。
 */
import { Content } from '@/components/kits/Content/Content'
import { Button } from '@/components/kits/Button/Button'
import { Card } from '@/components/kits/Card/Card'
import { Text } from '@/components/kits/Text/Text'
import { configPlugin } from '../../../tools/configPlugin'
import { popover } from '../popover'

/**
 * 展示触发、内容与关闭操作。
 * @returns 带开关的浮层
 * @example
 * <PairedRolesExample /> // 用触发按钮打开浮层
 */
export function PairedRolesExample() {
  const { plugins: popover_, controller: popoverController } =
    configPlugin(popover, {
      body: { $anchorPosition: 'top', $anchorGap: 'md' },
    })
  return (
    <Card class="example-card">
      <Content>
        <div class="example-card-head">
          <span>能力</span>
          <h2>Popover</h2>
        </div>
        <Text>按钮触发卡片，内容仍由使用方提供。</Text>
        <Button use={popover_.trigger}>打开说明</Button>
        <Card use={popover_.body}>
          <Text>这是锚定到按钮的补充内容。</Text>
          <Button
            on={{
              click() {
                popoverController.body.hidePopover()
              },
            }}
          >
            关闭
          </Button>
        </Card>
      </Content>
    </Card>
  )
}
