# 应用样式与主题

## 接入默认样式

UIKit 包根导入基础重置与样式层，并登记所用组件的规则。在 HTML 提供 `<style id="css-root"></style>`，静态导入完成后、渲染前调用 `cssRoot.mount()`，完整例子见 [首次接入](../../README.md#首次接入)。

只使用重置时可以导入 `@edsolater/uikit/css/all-base.css`。单独导入 `@edsolater/uikit/style-system` 不会登记 UIKit 组件规则。动态导入带样式的组件或更新规则登记后，再调用 `cssRoot.mount()` 提交当前规则。

## 显式采用基础主题

在需要默认设计的内容外包裹 `BasicUikitTheme`。它通过 Block 提供真实内容边界，在自身根节点设置背景，并提供可继承的字体、行高、正文颜色和色彩方案，不修改 html、body 或边界外内容。

```tsx
import { BasicUikitTheme, Page } from '@edsolater/uikit'

export function App() {
  return (
    <BasicUikitTheme>
      <Page title="项目概览">页面内容</Page>
    </BasicUikitTheme>
  )
}
```

基础主题不会接管子组件的外观，也不统一添加裸控件皮肤、滚动条皮肤或过渡。Input、Select 等组件自有的尺寸与交互状态在主题外仍然可用。业务可以定义自己的主题组件，组合公开 Token 与自身根样式；应用根的视口高度和页面外背景由应用决定。

主题颜色仍来自现有文档根 Token，BasicUikitTheme 不提供独立的局部明暗模式。只导入或挂载它的规则不会改变页面，必须实际渲染这个组件才会采用其外观。

## 调整组件实例

| 想调整什么 | 使用入口 | 例子 |
| --- | --- | --- |
| 组件的语义与状态 | 该组件的公开 Props | `<Button outlined danger>删除</Button>` |
| 布局、宽度或间距 | 组件公开的 `$` 配置 | `<Flow $col $gap="1rem">`、`<Grid $columns={3}>` |
| 整组来源或实例覆盖 | `$styleConfig` | `<Flow $styleConfig={{ $gap: gapSource }}>` |
| 自有内容的样式与主题材料 | Style System 规则和 Token | 给项目自己的内容 class 登记规则，并引用公开主题颜色 |

日常布局优先依靠组件的默认效果和公开配置。应用的全局背景归应用入口；组合已有组件时，由子组件继续拥有自己的样式。更多字段与优先级见 [样式配置](../guide/组件Props与Controller状态.md#样式配置与原生样式)。

## 控制明暗主题

UIKit 的主题材料读取文档根节点的 `data-theme`。固定暗色时可在 HTML 的 `<html>` 上设置 `data-theme="dark"`。需要运行时切换时，在应用根组件中使用包根的 `useUIThemeMode`，它把当前模式解析成根节点主题。

```tsx
import { Button, Flow, useUIThemeMode } from '@edsolater/uikit'

export function ThemeControls() {
  const theme = useUIThemeMode('system')
  return (
    <Flow>
      <Button onClick={() => { theme.set('light') }}>浅色</Button>
      <Button onClick={() => { theme.set('dark') }}>深色</Button>
      <Button onClick={() => { theme.set('system') }}>跟随系统</Button>
    </Flow>
  )
}
```

组件继续引用原主题 Token，切换根属性即可更新已挂载的样式。

## 登记自己的规则

为项目拥有的节点指定 class，在组件的 `.style.ts` 中通过 Style System 登记样式。规则可以直接引用共享材料，主题切换时由同一来源提供颜色。

```ts
import {
  baseSpace,
  contentColorTheme,
  rules,
} from '@edsolater/uikit/style-system'

rules('.OrderNote', {
  color: contentColorTheme,
  'padding-block': baseSpace,
})
```

在渲染前导入该样式文件。使用该规则的项目内容可以写成 `<Text class="OrderNote" p>订单说明</Text>`。需要自己的材料时用 `token(value, { name })` 定义，再交给 `rules` 或其他 Token。可从 [Style System 公开出口](../../src/style-system/index.ts) 查到规则、Token、条件、Mixin 和基础材料。
