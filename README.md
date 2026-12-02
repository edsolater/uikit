# UIKit

`@edsolater/uikit` 为 SolidJS 浏览器应用提供界面组件、响应式状态和样式能力。可以直接用 Button、Flow、Table 等组件搭建页面，也可以在需要原生节点时用 Piv 声明标签、属性和交互。

## 首次接入

在已有 Solid 2 浏览器项目中安装 UIKit。本版本要求 `solid-js` 与 `@solidjs/web` 都为 `2.0.0-rc.15`，以及 `@edsolater/fnkit` `^0.2.14`。完整版本约束见 [package.json](package.json) 的 `peerDependencies`。

```bash
bun add @edsolater/uikit '@edsolater/fnkit@^0.2.14' solid-js@2.0.0-rc.15 @solidjs/web@2.0.0-rc.15
```

使用支持 Solid 2 的 JSX 编译配置。Vite 项目在 `vite.config.ts` 的 `plugins` 注册 `@solidjs/vite-plugin` 的 `solid()`，本文例子使用 `3.0.0-next.50` 验证。TypeScript 设置 `"jsx": "preserve"` 和 `"jsxImportSource": "@solidjs/web"`。放入下面的 HTML 和入口文件，再用项目原有的开发命令启动。

`index.html`

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <style id="css-root"></style>
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`src/main.tsx`

```tsx
import { BasicUikitTheme, Button, Flow, Text, createState, render } from '@edsolater/uikit'
import { cssRoot } from '@edsolater/uikit/style-system'

function App() {
  const count = createState(0)
  return (
    <Flow $col>
      <Text>{count}</Text>
      <Button onClick={() => { count.set(value => value + 1) }}>
        增加
      </Button>
    </Flow>
  )
}

cssRoot.mount()
render(() => <BasicUikitTheme><App /></BasicUikitTheme>, document.getElementById('app')!)
```

包根导入会加载浏览器 Reset 并登记组件规则。`BasicUikitTheme` 是显式采用的默认主题边界，为其中内容提供字体、行高、正文颜色和背景；也可以省略它，使用项目自己的主题组件。导入 UIKit 不会给整个文档或裸控件安装默认皮肤。`cssRoot.mount()` 在渲染前将已登记规则写入 HTML 中的样式节点。点击按钮后，`Text` 会显示新的计数。

## 按任务阅读

| 要做的事 | 从哪里开始 |
| --- | --- |
| 选择布局、输入、内容或数据展示组件 | [组件目录与示例](docs/reference/Components.md) |
| 设置原生标签、属性、事件或节点引用 | [Piv 与通用 Props](docs/reference/Piv.md) |
| 传递响应式或异步输入 | [State 与 Source 指南](docs/guide/JSX与State的简洁写法.md) |
| 设置应用主题、局部样式或 Token | [应用样式与主题](docs/style/CSS使用.md) |
| 查询公开入口、控制已挂载组件或扩展能力 | [UIKit 使用文档](docs/README.md) |

使用方项目可在自己的 `AGENTS.md` 中引导 Agent 阅读安装包内的 [使用文档](docs/README.md#给使用方项目的-agent-添加入口)。
