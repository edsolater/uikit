# 状态灯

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
