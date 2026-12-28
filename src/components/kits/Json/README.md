# Json · 展示 JSON 数据

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts)

## Command

组件没有专用命令。通用入口 `Json.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `data` 必填 | `unknown` | 要展示的值。 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

Json 是独立的内容展示组件，接收可序列化的值或相应的 Source。直接使用时无需提供记录集合、列或视图配置。

```tsx
import { Json } from '@edsolater/uikit'

<Json data={{ identity: 'signal', H: 0.95, k: 2.958014567574979 }} />
```

组件按 `JSON.stringify(data, null, 2)` 生成文本。传入字符串时保留 JSON 字符串的引号与转义。缩进和换行保留，长字段按容器宽度折行，复制的文本不受视觉折行影响。字体沿用全局环境。

[Database](../Database/README.md) 选择 JSON 视图时直接传入原始记录。Json 独立负责序列化和排版。
