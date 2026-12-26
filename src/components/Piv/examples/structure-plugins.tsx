/**
 * Piv structure plugin 的本地 Example。
 * 它只服务本地 HTML 验证，不参与组件库正式导出。
 * 这里用可运行示例展示 insertBefore、appendChild、wrapOutside 和元素接入回调的使用边界。
 */
import { Loading, val } from '@/foundation'
import { Piv } from '../Piv'
import { Card } from '../../kits/Card/Card'
import { Content } from '../../kits/Content/Content'
import { createPivStructure } from '../plugin/structure'
import { configPlugin } from '../../plugins/tools/configPlugin'
import { createInactivePlugin } from '@/components/plugins/tools/createInactivePlugin'

const beforeLabel = createInactivePlugin({
  name: 'beforeLabel',
  // 在目标前插入标签
  pluginCore({ domProxy }) {
    const { insertBefore } = createPivStructure(domProxy)
    insertBefore(<Piv class="structure-tag">insertBefore 插入</Piv>)
    return {}
  },
})

const redDot = createInactivePlugin({
  name: 'appendRedDot',
  // 在目标内追加一个红点
  pluginCore({ domProxy }) {
    const { appendChild } = createPivStructure(domProxy)
    appendChild(
      <Piv
        as="span"
        class="structure-red-dot"
        htmlProps={{ 'aria-hidden': 'true' }}
      />,
    )
    return {}
  },
})

const outerWrapper = createInactivePlugin({
  name: 'wrapManager',
  // 给目标套一层外壳
  pluginCore({ domProxy }) {
    const { wrapOutside } = createPivStructure(domProxy)
    wrapOutside(<Piv class="structure-manager" />)
    return {}
  },
})

const tagNameLabel = createInactivePlugin({
  name: 'selfMeasure',
  // 在目标后显示它的标签名
  pluginCore({ domProxy }) {
    const { insertAfter } = createPivStructure(domProxy)
    insertAfter(
      <Piv class="structure-note">
        domProxy 适合读取当前 DOM 信息：
        <Loading>{val(domProxy).tagName.toLowerCase()}</Loading>
      </Piv>,
    )
    return {}
  },
})

/**
 * 展示插件如何在节点内外插入内容。
 * @returns 带前后内容和外层包装的示例
 * @example
 * <StructurePluginsExample /> // 对照四种插入位置
 */
export function StructurePluginsExample() {
  const beforeLabel_ = configPlugin(beforeLabel)
  const redDot_ = configPlugin(redDot)
  const outerWrapper_ = configPlugin(outerWrapper)
  const tagNameLabel_ = configPlugin(tagNameLabel)
  return (
    <Card class="example-card">
      <Content>
        <div class="example-card-head">
          <span>BasicPiv</span>
          <h2>Structure plugin</h2>
        </div>

        <div class="example-stack">
          <Piv class="structure-case" use={beforeLabel_}>
            before 用于在主体前方挂辅助标记。
          </Piv>

          <Piv as="button" class="structure-button" use={redDot_}>
            appendChild 红点
          </Piv>

          <Piv class="structure-editor" use={outerWrapper_}>
            <Piv class="structure-editor-title">wrap 管理器</Piv>
            <Piv class="structure-editor-body">
              主体仍然是这个 Piv，外层由插件接管布局边界。
            </Piv>
          </Piv>

          <Piv class="structure-case" use={tagNameLabel_}>
            element 参数用在插件需要读取当前 DOM 或继续组合端点 API 时。
          </Piv>
        </div>
      </Content>
    </Card>
  )
}
