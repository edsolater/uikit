# Board · 承载上层信息主体

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts)

## Command

组件没有专用命令。通用入口 `Board.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `soft` | `boolean` | 固定选项 |
| `solid` | `boolean` | 固定选项 |
| `variant` | `"soft" \| "solid"` | 承载方式 |
| `small` | `boolean` | 固定选项 |
| `large` | `boolean` | 固定选项 |
| `xlarge` | `boolean` | 固定选项 |
| `size` | `"small" \| "large" \| "xlarge"` | 尺寸分组 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

从 `@edsolater/uikit` 导入。

`boardBorder`

[样式内部使用](./styles.ts)的 Token 有 `boardMaterial`。
