/**
 * Droppable Example。
 * 内置拖动源只负责配合验收；独立拖动场景见 ../../draggable/examples/pointer-dragging.tsx。
 */
import { createState, source, val } from '@/foundation'
import { declareTokenStyles } from '@/style-system'
import { Piv } from '@/components/Piv/Piv'
import { Card } from '@/components/kits/Card/Card'
import { Content } from '@/components/kits/Content/Content'
import { configPlugin } from '../../../../tools/configPlugin'
import '@/components/plugins/kits/dragAndDrop/examples/grouped-drag-and-drop.style'
import { dragAndDrop } from '@/components/plugins/kits/dragAndDrop/dragAndDrop'
import { droppable } from '@/components/plugins/kits/dragAndDrop/droppable/droppable'

/**
 * 显示刚收到的内容。
 * @param received - 接收区最近收到的文本
 * @param waiting - 还没收到内容时的提示
 * @returns 带“已接收”前缀的文本，没有内容时显示等待提示
 */
function describeDropResult(received: string | undefined, waiting: string) {
  return received ? `已接收：${received}` : waiting
}

/**
 * 展示页面内拖放和外部文件拖入。
 * @returns 两种拖放结果的展示区
 * @example
 * <InternalAndFileDropExample /> // 拖入文件后显示结果
 */
export function InternalAndFileDropExample() {
  const payloadResult = createState<string>()
  const fileResult = createState<string>()

  const {
    plugins: { draggable: draggable_, droppable: droppable_ },
  } = configPlugin(dragAndDrop, {
    draggable: { payload: { widget: 'weather' } },
    droppable: {
      accepts: ({ kind }) => kind === 'internal',
      onDrop: ({ payload }) => payloadResult.set(JSON.stringify(payload)),
    },
  })
  const fileDroppable_ = configPlugin(droppable, {
    accepts: ({ kind, files }) => kind === 'external' && files.length > 0,
    dropEffect: 'copy',
    // 显示收到的文件信息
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
            <Piv use={draggable_} class="drag-drop-example-card">
              拖动 Widget payload
            </Piv>
            <Piv
              use={droppable_}
              class="drag-drop-example-target"
              style={declareTokenStyles({ 'drop-received': source(payloadResult, value => value ? 1 : 0) })}
              htmlProps={{ 'data-drop-received': val(payloadResult) ? 'true' : false }}
            >
              <span class="drag-drop-example-target-label">
                接收 UIKit payload
              </span>
              <output class="drag-drop-example-target-result" aria-live="polite">
                {describeDropResult(val(payloadResult), '等待放下')}
              </output>
            </Piv>
          </div>

          <div class="drag-drop-example-stack">
            <Piv
              use={fileDroppable_}
              class="drag-drop-example-target"
              style={declareTokenStyles({ 'drop-received': source(fileResult, value => value ? 1 : 0) })}
              htmlProps={{ 'data-drop-received': val(fileResult) ? 'true' : false }}
            >
              <span class="drag-drop-example-target-label">
                把系统文件拖到这里
              </span>
              <output class="drag-drop-example-target-result" aria-live="polite">
                {describeDropResult(val(fileResult), '可以从桌面或文件管理器拖入文件')}
              </output>
            </Piv>
          </div>
        </div>
      </Content>
    </Card>
  )
}
