# Link · 导航到目标页面

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

| 调用或地址 | 作用 |
| --- | --- |
| `runCommand('Link.click')` | 按当前链接配置导航 |

通用入口 `Link.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `children` | `JSX.Element` | 链接文字或内容 |
| `href` 必填 | `string` | 导航目标。 |
| `openInNewTab` | `boolean` | 当前是否另开标签页。来源为空或为 false 时沿用原生导航。 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。
