# Details · 按需展开内容

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

| 调用或地址 | 作用 |
| --- | --- |
| `runCommand('Details.open')` | 展开内容 |
| `runCommand('Details.close')` | 收起内容 |
| `runCommand('Details.toggle', [open])` | 提供 `onToggle` 后可用，直接调用回调 |

通用入口 `Details.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `children` | `JSX.Element` | 展开后显示的内容 |
| `summary` 必填 | `JSXable` | 展开和收起时均可见的摘要。 |
| `open` | `boolean` | 省略时初始展开，传入 false 时初始收起。 |
| `onToggle` | `((open: boolean) => void)` | 通知展开状态变化。 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。
