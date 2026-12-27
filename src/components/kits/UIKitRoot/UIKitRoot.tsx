/** UIKit 的应用根：接入基础样式、默认主题与唯一应用根上下文。 */
import '@/css/uikit-root.css'
import { installTextSelectionCapability } from '@/capabilities/browser/document/textSelection'
import { onMount } from '@/foundation'
import { cssRoot } from '@/style-system'
import { kit } from '../../tools/kit'
import { Piv } from '../../Piv/Piv'
import { componentName, type UIKitRootProps } from './UIKitRoot.prop'
import './UIKitRoot.style'

/** 在读取子内容前提交静态样式，文档级宿主不随组件卸载移除。 */
export const UIKitRoot = kit<UIKitRootProps>(
  {
    name: componentName,
    contextRoot: true,
    componentDescription: '接入 UIKit 应用根',
  },
  // Kit 在创建子内容前检查唯一根，卸载时释放实例入口。
  (props, { name }) => {
    cssRoot.mount({ createHost: true })
    return (
      <Piv shadowProps={props} class={name} domRef={root => onMount(() => installTextSelectionCapability(root))}>
        {props.children}
      </Piv>
    )
  },
)
