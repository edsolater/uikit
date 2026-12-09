/**
 * Droppable Example。
 * 内置拖动源只负责配合验收；独立拖动场景见 ../../draggable/examples/pointer-dragging.tsx。
 */
import { createState, Show, val, type Source } from '@/foundation'
import { Piv } from '@/components/Piv/Piv'
import { Card } from '@/components/kits/Card/Card'
import { Content } from '@/components/kits/Content/Content'
import '@/components/plugins/kits/dragAndDrop/examples/grouped-drag-and-drop.style'
import { dragAndDrop } from '@/components/plugins/kits/dragAndDrop/dragAndDrop'
import { droppable as createDroppable } from '@/components/plugins/kits/dragAndDrop/droppable/droppable'

function renderDropResult(received: Source<string | undefined>, waiting: string) {
  return (
    <output class="drag-drop-example-target-result" aria-live="polite">
      <Show keyed when={received} fallback={waiting}>
        {result => `已接收：${result}`}
      </Show>
    </output>
  )
}

export function InternalAndFileDropExample() {
  const payloadResult = createState<string>()
  const fileResult = createState<string>()

  const {
    plugins: { draggable, droppable },
  } = dragAndDrop({
    draggable: { payload: { widget: 'weather' } },
    droppable: {
      accepts: ({ kind }) => kind === 'internal',
      onDrop: ({ payload }) => payloadResult.set(JSON.stringify(payload)),
    },
  })
  const fileDroppable = createDroppable({
    accepts: ({ kind, files }) => kind === 'external' && files.length > 0,
    dropEffect: 'copy',
    onDrop: ({ files }) => {
      fileResult.set(
        files.length > 0
          ? files.map(file => file.name).join('、')
          : '浏览器没有公开文件名',
      )
    },
  })

  return (
    <Card class="example-card">
      <Content>
        <div class="example-card-head">
          <span>Plugin</span>
          <h2>Droppable</h2>
        </div>
        <p>第一个接收端与 draggable 配合；第二个接收端独立接收系统外部文件。</p>

        <div class="drag-drop-example-grid">
          <div class="drag-drop-example-stack">
            <Piv use={draggable} class="drag-drop-example-card">
              拖动 Widget payload
            </Piv>
            <Piv
              use={droppable}
              class="drag-drop-example-target"
              htmlProps={{ 'data-drop-received': val(payloadResult) ? 'true' : false }}
            >
              <span class="drag-drop-example-target-label">
                接收 UIKit payload
              </span>
              {renderDropResult(payloadResult, '等待放下')}
            </Piv>
          </div>

          <div class="drag-drop-example-stack">
            <Piv
              use={fileDroppable}
              class="drag-drop-example-target"
              htmlProps={{ 'data-drop-received': val(fileResult) ? 'true' : false }}
            >
              <span class="drag-drop-example-target-label">
                把系统文件拖到这里
              </span>
              {renderDropResult(fileResult, '可以从桌面或文件管理器拖入文件')}
            </Piv>
          </div>
        </div>
      </Content>
    </Card>
  )
}
