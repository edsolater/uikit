/** 示例应用只组合公共应用根与业务页面。 */
import { UIKitRoot } from '@/components/kits/UIKitRoot/UIKitRoot'
import { kit, kitPropDefinition, type KitProps } from '@/components/tools/kit'
import ExampleDashboard from './pages/ExampleDashboard'

/** 根上下文、样式接入和默认主题由 UIKitRoot 统一提供。 */
const App = kit<KitProps, { props: object }, typeof kitPropDefinition>(
  {
    name: 'App',
    componentDescription: '组织示例浏览应用',
    propDefinition: kitPropDefinition,
  },
  () => (
    <UIKitRoot>
      <ExampleDashboard />
    </UIKitRoot>
  ),
)

export default App
