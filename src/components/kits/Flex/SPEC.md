# Flex

Flex 把一组界面项沿一个主轴依次排列。默认横排、允许换行并在交叉轴居中。使用 `$col` 纵排，使用 `$row` 显式横排。需要同时按行和列分配空间时用 Grid；标题、段落等信息由 Content 的普通文档流承载。

需要把名称和提示分置两端时，用 `$justify="space-between"` 分配主轴剩余空间。横排时若两项放不下，提示自然移至下一行。`$align` 仍控制交叉轴。见[独立组装菜单](../../plugins/kits/menu/examples/shared-actions.tsx)。

直接使用 [Container](../Container/SPEC.md) 作为布局根，清除普通直接子项的外边距，以 `gap` 控制间距。保留内容撑宽能力和外层尺寸查询范围。

间距优先使用组件默认，外界只组织相关信息。需要明确表达更紧密的一组内容时使用 `$gap="compact"`，具体空间材料由 Flex 自己决定；Field 已为字段内容采用紧密排列，使用方无需逐项指定间距。`$gap="auto"` 或清空配置都会撤去实例覆盖，恢复当前共享默认。其他 CSS gap 字符串仍可用于特殊布局的逃生舱，不作为常规用法。

需要在间隙绘制分隔线时，`$rowRule` 和 `$columnRule` 分别接受原生 `row-rule` 和 `column-rule` 的 CSS 值。两者默认都不绘制，清空配置即恢复默认。绘线由布局根负责，子项结构和间距独立于线条配置。

[方向和间隙线演示](examples/direction-switching.tsx)展示可改变方向的一组动作，以及以行间隙线分隔的交班记录。
