# 应用样式与主题

## 通过 UIKitRoot 接入

从包根导入并渲染 `<UIKitRoot><App /></UIKitRoot>`，即可取得根上下文、基础 CSS 和默认主题，无需准备 HTML 样式宿主或手动调用 `cssRoot.mount()`。完整例子见 [首次接入](../../README.md#首次接入)。

UIKitRoot 静态加载 `uikit-root.css → reset.css`，在读取子内容前编译静态登记的规则，并创建或借用文档级 `style#css-root`。多个或嵌套的 Root 共用这一投影，各自拥有独立根上下文；宿主不随单个 Root 卸载删除。

## 根边界与默认主题

UIKitRoot 以自己的根节点承载业务内容，提供最小视口高度、默认字体、行高、正文颜色与背景。主题只声明根自身的外观，通过自然继承作用于内容，不修改 html、body 或边界外的节点，不通过后代选择器接管子组件。

```tsx
import { UIKitRoot, Page } from '@edsolater/uikit'

export function App() {
  return (
    <UIKitRoot>
      <Page title="项目概览">页面内容</Page>
    </UIKitRoot>
  )
}
```

颜色仍来自文档根的公开主题 Token，UIKitRoot 不建立独立局部明暗模式。Input、Select 等组件继续拥有自己的尺寸和状态；基础规则加载不等于给裸控件安装皮肤，也不强制全局动效或滚动条外观。

## 只使用底层样式能力

单独导入 `@edsolater/uikit/style-system` 不登记 UIKit 组件规则。底层使用方自行安排基础 CSS 与规则登记，可以显式导入 `@edsolater/uikit/css/uikit-root.css`。`cssRoot.mount()` 默认要求已有有效的 `style#css-root`；明确调用 `cssRoot.mount({ createHost: true })` 才会在编译成功后创建缺失宿主。已有宿主的前缀保留；同名非 style 元素或不可用样式表会明确报错。

动态导入带样式的组件或更新规则登记后，可以再次调用 `cssRoot.mount()` 提交当前源账本。文档中的静态规则仍应先于 UIKitRoot 渲染导入，不为每个子组件重复挂载。

## 调整组件实例

| 想调整什么 | 使用入口 | 例子 |
| --- | --- | --- |
| 组件的语义与状态 | 该组件的公开 Props | `<Button outlined danger>删除</Button>` |
| 布局、宽度或间距 | 组件默认及必要的语义配置 | `<Flex $col>`、`<Flex $gap="compact">`、`<Grid $columns={3}>` |
| 整组来源或实例覆盖 | `$styleConfig` | `<Flex $styleConfig={{ $gap: gapSource }}>` |
| 自有内容的样式与主题材料 | Style System 规则和 Token | 给项目自己的内容 class 登记规则，并引用公开主题颜色 |

日常布局优先依靠组件的默认效果，由业务组织信息。例如 Field 自行承担字段内部的紧密排列。Flex 的 `compact` 表达紧密关联，`auto` 或清空配置恢复组件默认；原始 CSS gap 字符串仅作为特殊需求的逃生舱。应用的全局背景归应用入口；组合已有组件时，由子组件继续拥有自己的样式。更多字段与优先级见 [样式配置](../guide/组件Props与Controller状态.md#样式配置与原生样式)。

## 控制明暗主题

UIKit 的主题材料读取文档根节点的 `data-theme`。固定暗色时可在 HTML 的 `<html>` 上设置 `data-theme="dark"`。需要运行时切换时，在应用根组件中使用包根的 `useUIThemeMode`，它把当前模式解析成根节点主题。

```tsx
import { Button, Flex, useUIThemeMode } from '@edsolater/uikit'

export function ThemeControls() {
  const theme = useUIThemeMode('system')
  return (
    <Flex>
      <Button onClick={() => { theme.set('light') }}>浅色</Button>
      <Button onClick={() => { theme.set('dark') }}>深色</Button>
      <Button onClick={() => { theme.set('system') }}>跟随系统</Button>
    </Flex>
  )
}
```

组件继续引用原主题 Token，切换根属性即可更新已挂载的样式。

## 登记自己的规则

为项目拥有的节点指定 class，在组件的 `.style.ts` 中通过 Style System 登记样式。规则可以直接引用共享材料，主题切换时由同一来源提供颜色。

```ts
import {
  add,
  baseSpace,
  contentColorTheme,
  rules,
} from '@edsolater/uikit/style-system'

rules('.OrderNote', {
  color: contentColorTheme,
  'padding-block': add(baseSpace, '4px'),
})
```

在渲染前导入该样式文件。使用该规则的内容可以写成 `<Text class="OrderNote">订单说明</Text>`。`add` 接收 `JSSValuable`，所以可以直接传入 `baseSpace` 和 `'4px'`。其 `JSSValue` 结果可直接用于属性或继续参与计算。需要把结果作为独立变量控制时，用 `token(value, { name })` 定义。[Style System 公开出口](../../src/style-system/index.ts)
