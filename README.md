# UIKit

`@edsolater/uikit` 为 SolidJS 浏览器应用提供界面组件、响应式状态和样式能力。可以直接用 Button、Flex、Table 等组件搭建页面，也可以在需要原生节点时用 Piv 声明标签、属性和交互。

给已有节点添加交互或布局能力时，先查 [Plugin 能力索引](docs/reference/PluginIndex.md)。配置和接入示例见 [Plugin 使用参考](docs/reference/Plugin.md)。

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
  </head>
  <body>
    <div id="app"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`src/main.tsx`

```tsx
import { UIKitRoot, Button, Flex, Text, createState, render } from '@edsolater/uikit'

function App() {
  const count = createState(0)
  return (
    <Flex $col>
      <Text>{count}</Text>
      <Button onClick={() => { count.set(value => value + 1) }}>
        增加
      </Button>
    </Flex>
  )
}

render(() => <UIKitRoot><App /></UIKitRoot>, document.getElementById('app')!)
```

使用 `UIKitRoot` 统一接入根上下文、基础 CSS 和默认主题，无需在 HTML 准备样式节点或手动挂载。它提供应用根节点，业务 App 继续组合页面内容。样式宿主由 CSSRoot 持有至文档结束，同一时间只能挂载一个 UIKitRoot，卸载后仍保留共享样式。点击按钮后，`Text` 会显示新的计数。

## 按任务阅读

| 要做的事 | 从哪里开始 |
| --- | --- |
| 选择布局、输入、内容或数据展示组件 | [组件目录与示例](docs/reference/Components.md) |
| 设置原生标签、属性、事件或节点引用 | [Piv 与通用 Props](docs/reference/Piv.md) |
| 传递响应式或异步输入 | [State 与 Source 指南](docs/guide/JSX与State的简洁写法.md) |
| 设置应用主题、局部样式或 Token | [应用样式与主题](docs/style/CSS使用.md) |
| 查询公开入口、控制已挂载组件或扩展能力 | [UIKit 使用文档](docs/README.md) |

使用方项目可在自己的 `AGENTS.md` 中引导 Agent 阅读安装包内的 [使用文档](docs/README.md#给使用方项目的-agent-添加入口)。

## 检查 UIKit 源码

在 UIKit 同级目录放置 [ScriptKit](../scriptkit/README.md)，先在其中运行一次 `bun install`。回到 UIKit 后，用 `bun run scriptkit:fill-tsdoc 文件.ts` 预览模板，用 `bun run scriptkit:check-tsdoc 文件.ts` 检查说明。

在 UIKit 根目录运行 `bun run scriptkit:analyze-function src --compare ../uikit-before`，对照同一入口修改前后的实现、状态交接和等待位置。将 `../uikit-before` 换成带有对应源码和 `tsconfig.json` 的基线工程目录。跨模块审查可将命令名换成 `scriptkit:analyze-domain`。静态对照不能测出实际等待时间，涉及异步交付时还要验证结果何时可用。

审查 UIKit 的圈复杂度、认知复杂度和调用链时，把 FNKit 的公开能力视为原语，追到调用处为止。核对调用所依赖的公开契约，保留 UIKit 自己的参数计算、判断、回调和结果处理，不展开或累计 FNKit 内部实现。
