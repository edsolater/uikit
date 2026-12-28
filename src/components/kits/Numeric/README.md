# Numeric · 按有效位数显示数字

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts)

## Command

组件没有专用命令。通用入口 `Numeric.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `value` | `number \| null` | 要显示的数字 |
| `significantDigits` | `number` | 显示的有效位数 |
| `percent` | `boolean` | 将输入比值按百分比格式显示。 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。
