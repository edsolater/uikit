/**
 * Card 的本地 Example：验证独立信息单元的默认形态、声量和尺寸。
 *
 * 在一张卡片里并排展示不同尺寸和外观的子卡片。
 *
 * Card 保留内容首尾的外边距，正文裁边由卡片内的 Content 负责。
 */
import { Card } from '../Card'
import { Content } from '../../Content/Content'
import { Flex } from '../../Flex/Flex'
import { configPlugin } from '../../../plugins/tools/configPlugin'
import { clickable } from '../../../plugins/kits/clickable/clickable'
import './appearance-and-size.style'

/**
 * 展示四种卡片尺寸和柔和、实体两种外观。
 * @returns 卡片外观对照
 * @example
 * <AppearanceAndSizeExample /> // 对照卡片尺寸与外观
 */
export function AppearanceAndSizeExample() {
  const { plugin: cardClickable_ } = configPlugin(clickable)
  return (
    <Card class="example-card">
      <Content>
        <Flex $col>
          <div class="example-card-head">
            <span>组件</span>
            <h2>Card</h2>
          </div>
          <p>
            省略属性即可得到完整信息卡片；variant 调整视觉声量，size
            调整内部容纳尺度。
          </p>

          <div class="card-example-grid">
            <Card class="card-example-item" small use={cardClickable_}>
              <Flex $col>
                <strong>紧凑</strong>
                <span>紧凑信息单元</span>
              </Flex>
            </Card>
            <Card class="card-example-item">
              <Flex $col>
                <strong>默认</strong>
                <span>普通信息单元</span>
              </Flex>
            </Card>
            <Card class="card-example-item" large>
              <Flex $col>
                <strong>宽松</strong>
                <span>宽松信息单元</span>
              </Flex>
            </Card>
            <Card class="card-example-item" xlarge>
              <Flex $col>
                <strong>大尺寸</strong>
                <span>大尺寸信息单元</span>
              </Flex>
            </Card>
            <Card class="card-example-item" soft>
              <Flex $col>
                <strong>柔和</strong>
                <span>低声量辅助卡片</span>
              </Flex>
            </Card>
            <Card class="card-example-item" solid>
              <Flex $col>
                <strong>实体</strong>
                <span>稳定对比的实体卡片</span>
              </Flex>
            </Card>
          </div>
        </Flex>
      </Content>
    </Card>
  )
}
