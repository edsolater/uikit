# 图标

`Icon` 在文字旁显示一个辅助图形。外层 `Piv as="span"` 承接组件管理，内部原生 SVG 继承周围文字的颜色，绘制单条路径。图形从辅助技术中隐藏，含义由旁边的文字或外层控件的无障碍名称提供。

图标以周围字号为参考，宽高取同一最近档位。最小为 16px，到 24px 按 4px 递增，随后按 8px 递增。正好落在两个档位之间时取较大档。

```tsx
import { Icon, settings } from '@edsolater/uikit'

<Icon shape={settings} />
<Icon shape={settings} filled />
```

`shape` 传入图形的原始 `viewBox`、`outline` 及可选的 `filled` 路径。`filled` 默认关闭，开启时选用填充路径。只提供轮廓路径的图形在两种模式下使用同一条路径。两个字段均接受响应式来源。

Icon 默认按块级布局。它消费普通 Token [`contextDisplay`](../../../../docs/style/Token使用方法.md#context-token)；该 Token 的默认值发布在 root。Icon 响应 Text 和 Heading 提供的行内块环境，与文字同行并对齐文字中部。Flex 和 Grid 为后代重设块级环境；其中嵌套的 Text 或 Heading 可以再次提供行内块环境。

包入口提供 `navigationLink`、`settings` 和 `soundWave` 三个图形。也可传入符合 `IconShape` 的图形。[图标示例](examples/icon-variants.tsx)
