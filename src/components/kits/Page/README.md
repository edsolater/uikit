# Page · 组织页面标题、说明、动作与内容

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

组件没有专用命令。通用入口 `Page.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `children` | `JSX.Element` | 页面正文 |
| `title` | `string` | 标题 |
| `subtitle` | `string` | 可见副标题，保持正文语义，不用作结构查看元数据。 |
| `actions` | `JSX.Element` | 页面操作区 |

样式配置可直接写成 `$viewport`。

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

[样式内部使用](./styles.ts)的 Token 有 `display`、`blockSize`。
