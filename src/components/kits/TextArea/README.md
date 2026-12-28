# TextArea · 编辑多行文字

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

| 调用或地址 | 作用 |
| --- | --- |
| `runCommand('TextArea.focus')` | 聚焦输入框 |
| `runCommand('TextArea.blur')` | 移出焦点 |
| `runCommand('TextArea.input', [value])` | 提供 `onInput` 后可用，直接调用回调 |

通用入口 `TextArea.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `name` | `string` | 表单字段名，也可用作实例别名 |
| `value` 必填 | `string` | 允许由补充声明提供，原生编辑框读取时必须有值。 |
| `placeholder` | `string` | 未输入时显示的占位文字 |
| `disabled` | `boolean` | 禁用状态 |
| `required` | `boolean` | 是否必填 |
| `rows` | `number` | 可见文本行数 |
| `onInput` | `((value: string) => void)` | 接收文本变化。 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

[样式内部使用](./styles.ts)的 Token 有 `textAreaOpacity`。
