# Group

Group 组织共同描述同一主体的内容。例如，一个模型的名称、用途和指标共同组成一组。Group 自带四周外边距，组内仍由内容和所用组件决定怎样排列。

Group 默认使用普通 `div`，在无序列表中可用 `as="li"` 保留原生列表项语义。它可以独立使用。作为 [Content](../Content/SPEC.md) 的直系子项时，Content 处理外缘；作为 Flow 或 Grid 的直系子项时，父容器的 `gap` 接管子项间距。
