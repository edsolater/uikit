# StatusLight · 提示相邻状态

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

组件没有专用命令。通用入口 `StatusLight.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `status` 必填 | `string \| boolean` | 决定指示灯外观的状态。 |
| `statusColor` | `Readonly<Record<string, StatusLightAppearance>>` | 按状态名指定指示灯外观 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

[样式内部使用](./styles.ts)的 Token 有 `lightOn`、`lightGlow`。

## 状态灯

`StatusLight` 在状态文字旁显示一颗小圆点。界面提供状态的文字说明，圆点及光晕给读者额外的视觉提示。组件渲染为不带内容的行内 `span`，默认对辅助技术隐藏。

```tsx
<Flex>
  <StatusLight status={true} />
  <Text inline>服务已连接</Text>
</Flex>
```

`status` 接收布尔值或字符串，也可传递响应式来源。默认布尔值 `true` 显示带柔和光晕的绿点，`false` 显示浅灰色圆点。未配置颜色的字符串状态也显示浅灰色圆点。

`statusColor` 按 `String(status)` 查找调用方提供的颜色。键区分大小写，只读取映射自己的字段。颜色字符串只绘制灯芯，`{ color, glow: true }` 用同色增加光晕。颜色映射及当前状态变化时，灯会随之更新。

```tsx
<StatusLight status="ready" statusColor={{ ready: { color: 'seagreen', glow: true }, starting: 'darkorange' }} />
```

示例站的 `/examples/status-light` 可以比较默认状态与自定义映射，并切换实际状态。[服务状态示例源码](examples/service-status.tsx)
