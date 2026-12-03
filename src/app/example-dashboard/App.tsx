/** 示例应用只组合公共应用根与业务页面。 */
import { UIKitRoot } from '@/components/kits/UIKitRoot/UIKitRoot'
import { ComponentIdentityMarker } from '@/components/tools/ComponentIdentityMarker/ComponentIdentityMarker'
import ExampleDashboard from './pages/ExampleDashboard'

/** 根上下文、样式接入和默认主题由 UIKitRoot 统一提供。 */
export default function App() {
  return (
    <ComponentIdentityMarker componentName="App" componentDescription="组织示例浏览应用">
      <UIKitRoot>
        <ExampleDashboard />
      </UIKitRoot>
    </ComponentIdentityMarker>
  )
}
