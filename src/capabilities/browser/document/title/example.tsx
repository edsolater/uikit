/**
 * useDocumentTitle 的本地 Example。
 * 它只服务本地 HTML 验证，不参与 hooks 正式导出。
 */
import { Button, Card, Content } from '@/components'
import { source, createState, val } from '@/foundation'
import { useDocumentTitle } from './hook'

/**
 * 展示如何切换浏览器标题。
 * @returns 带标题切换操作的示例
 * @example
 * <UseDocumentTitleExample /> // 切换后观察标签页标题
 */
export function UseDocumentTitleExample() {
  const titles = ['UIKit Examples', 'Button Preview', 'Hook Preview']
  const titleIndex = createState(0)
  const currentTitle = useDocumentTitle(
    source(titleIndex, index => titles[index]),
  )

  return (
    <Card class="example-card">
      <Content>
        <div class="example-card-head">
          <span>Hook</span>
          <h2>useDocumentTitle</h2>
        </div>
        <p>当前浏览器标题会随按钮切换，并实时返回。</p>
        <div class="title-card">
          <strong>{val(currentTitle)}</strong>
          <Button
            plain
            onClick={() => {
              titleIndex.set(index => (index + 1) % titles.length)
            }}
          >
            Switch title
          </Button>
        </div>
      </Content>
    </Card>
  )
}
