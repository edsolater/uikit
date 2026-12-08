# 图标

`Icon` 在文字旁显示一个辅助图形。外层 `Piv as="span"` 承接组件管理，内部原生 SVG 继承周围文字的颜色，绘制单条路径。图形从辅助技术中隐藏，含义由旁边的文字或外层控件的无障碍名称提供。

图标以周围字号为参考，宽高取同一最近档位。最小为 16px，到 24px 按 4px 递增，随后按 8px 递增。正好落在两个档位之间时取较大档。

```tsx
import { Icon, settings } from '@edsolater/uikit'

<Icon shape={settings} />
<Icon shape={settings} filled />
```

`shape` 传入图形的原始 `viewBox`、`outline` 及可选的 `filled` 路径。`filled` 默认关闭，开启时选用填充路径。只提供轮廓路径的图形在两种模式下使用同一条路径。两个字段均接受响应式来源。

Icon 默认按块级布局。Text 和 Heading 通过 `--special-variable` 让 Icon 以行内块与文字同行，图标以 `vertical-align: middle` 对齐同一行的文字。Flex 和 Grid 将变量重置为块级，其中嵌套的 Text 或 Heading 可以再次启用行内布局。

包入口提供 `navigationLink`、`settings` 和 `soundWave` 三个图形。也可传入符合 `IconShape` 的图形。[图标示例](examples/icon-variants.tsx)
