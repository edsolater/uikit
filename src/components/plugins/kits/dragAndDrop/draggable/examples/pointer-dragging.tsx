/** Draggable Example：验证原始元素移动不依赖 Droppable。 */
import { Piv } from '@/components/Piv/Piv'
import { Card } from '@/components/kits/Card/Card'
import { Content } from '@/components/kits/Content/Content'
import '@/components/plugins/kits/dragAndDrop/examples/grouped-drag-and-drop.style'
import { draggable } from '../draggable'

/**
 * 展示如何用指针拖动卡片。
 * @returns 可拖动的示例
 * @example
 * <PointerDraggingExample /> // 按住并移动卡片
 */
export function PointerDraggingExample() {
  return (
    <Card class="example-card">
      <Content>
        <div class="example-card-head">
          <span>Plugin</span>
          <h2>Draggable</h2>
        </div>
        <p>
          拖动卡片时，原始元素在 Top Layer
          跟随指针；原位置只留下参与布局、没有内容和状态的几何轮廓。
        </p>

        <Piv
          use={draggable({ payload: 'Weather payload' })}
          class="drag-drop-example-card"
        >
          拖动 Weather
        </Piv>
      </Content>
    </Card>
  )
}
