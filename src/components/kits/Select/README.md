# Select · 从有限选项中选择

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

| 调用或地址 | 作用 |
| --- | --- |
| `runCommand('Select.select', ['blue'])` | 选中有效的新选项，未禁用时交给 onChange |
| `runCommand('Select.change', [value])` | 提供 `onChange` 后可用，直接调用回调 |

通用入口 `Select.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `name` | `string` | 表单字段名，也可用作实例别名 |
| `value` 必填 | `string` | 所选项的值。 |
| `options` 必填 | `{ value: string; label: string; }[]` | 可由补充声明提供。value 标识选项，同值的新文字更新原节点。 |
| `disabled` | `boolean` | 禁用状态 |
| `required` | `boolean` | 是否必填 |
| `onChange` | `((value: string) => void)` | 通知选择变化。 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

[样式内部使用](./styles.ts)的 Token 有 `pickerSupported`、`selectOpacity`、`optionChecked`。
