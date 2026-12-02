# Flow

Flow 把一组相关子项沿一个方向顺序排列。默认横排、允许换行并在交叉轴居中。使用 `$col` 纵排，使用 `$row` 显式横排。二维轨道由 Grid 提供。

Flow 和 Grid 都以 [Block](../Block/SPEC.md) 作为承载根。Block 处理子项到达根节点首尾的外边距，Flow 和 Grid 各自负责排列及间隙样式。

`$gap` 设置子项间距。需要在间隙绘制分隔线时，`$rowRule` 和 `$columnRule` 分别接受原生 `row-rule` 和 `column-rule` 的 CSS 值。两者默认都不绘制，清空配置即恢复默认。绘线由布局根负责，子项结构和间距独立于线条配置。

[方向和间隙线演示](examples/direction-switching.tsx)展示可改变方向的一组动作，以及以行间隙线分隔的交班记录。
