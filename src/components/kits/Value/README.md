# Value · 按值的类型和格式规则显示内容

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts)

## Command

组件没有专用命令。通用入口 `Value.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

可用 `string`、`number`、`boolean`、`date` 之一显式选择值的解释方式。

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `children` | `ValueType` | 待格式化的原始值 |
| `render` | `readonly ValueRenderRule<NoInfer<ValueType>>[]` | 按声明顺序匹配原值。首个命中的结果直接显示，允许返回空内容。 |
| `percent` | `boolean` | 数字以比值为输入，启用后以百分比显示。 |
| `significantDigits` | `number` | 固定显示的数字有效位数，默认三位。 |
| `dateFormat` | `string` | 日期格式，默认 YYYY-MM-DD HH:mm:ss，使用本地时区。 |
| `maxLength` | `number` | 最多保留的 UTF-16 码元数，超出时另加省略号。 |

样式配置可直接写成 `$small`。

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。
