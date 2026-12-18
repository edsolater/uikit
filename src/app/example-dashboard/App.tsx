/** 示例应用只组合公共应用根与业务页面。 */
import { UIKitRoot } from '@/components/kits/UIKitRoot/UIKitRoot'
import { kit, type KitProps } from '@/components/tools/kit'
import ExampleDashboard from './pages/ExampleDashboard'

/** 根上下文、样式接入和默认主题由 UIKitRoot 统一提供。 */
const App = kit<KitProps>(
  {
    name: 'App',
    componentDescription: '组织示例浏览应用',
  },
  // 为示例面板接入 UIKit 根节点
  () => (
    <UIKitRoot>
      <ExampleDashboard />
    </UIKitRoot>
  ),
)

export default App
