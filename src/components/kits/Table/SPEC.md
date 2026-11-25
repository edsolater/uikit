# Table

- Table 将记录按指定列显示为语义表格，渲染器取得原始记录和行号；列宽、紧凑显示与单元格强度由组件自身表达。
- `$stickyHeader` 固定表头，`$stickyFirstColumn` 固定首列，交叉格同时固定；二者默认关闭。
- `$maxHeight` 限制表格自身滚动容器，需纵向滚动表头时与固定表头共同使用；横纵滚动共用这一容器。
- 固定首列有不透明底，原有强度着色保持；不启用固定时维持原表格行为。
- 固定单元格仅在相应边缘实际吸附时显示阴影，依靠具名原生 scroll-state 容器，不监听滚动事件。
- `selectableColumns` 指定可选列，`cellSelection` 由调用方持有，`onCellSelect` 交付原行、行号和列 key；`cellAriaLabel` 为可选格提供名称。未提供选择回调或列时保持普通单元格。
