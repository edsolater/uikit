# BasicUikitTheme

BasicUikitTheme 是业务显式采用的基础主题边界，为其中内容提供默认字体、行高、中西文排版、正文颜色、背景和浏览器色彩方案。业务可以采用它，也可以建立自己的主题组件；导入 UIKit 或挂载规则不等于采用这套页面设计。

模板根是 Block，保持子结构与首尾 margin 裁切。组件通过 Kit 登记自己的身份，Block 保留承载身份；二者共用一个真实节点。公共节点输入与 children 交给该根，不修改 html、body 或其他区域。

主题规则只作用于自身根节点，内容通过 CSS 自然继承获得默认值。组件不通过后代标签选择器改写子组件，不统一添加滚动条皮肤、过渡或裸控件外观。Input、Select 等组件独立拥有尺寸与状态，不依赖 BasicUikitTheme 才能使用。

颜色材料继续使用 Style System 的公开主题 Token，明暗模式仍由文档根 `data-theme` 决定。这里提供外观边界，不提供独立的局部明暗模式，也不替换主题 Token 的根作用域。

```tsx
<BasicUikitTheme>
  <Page title="项目概览">页面内容</Page>
</BasicUikitTheme>
```
