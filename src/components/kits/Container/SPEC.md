# Container

Container 组织排版空间，默认由外部布局分配宽度。后代可以用 `@container (inline-size < 30rem)` 或 `cqi` 随可用空间调整呈现。需要保留标题层级和段落阅读间距时，将 Content 放入 Container。

Container、Flex 和 Grid 清除普通直接子项的外边距，间距由容器安排。对话框、带 popover 属性的元素及全屏元素自行定位，保留自身外边距。子项内部排版不受影响。

Flex 和 Grid 直接使用 Container 作为根节点，不额外包裹元素。两者默认关闭行内尺寸隔离，可以由内容撑宽。需要查询边界时，在分配空间的位置使用 Container。嵌套时，未命名的行内尺寸查询匹配最近的可用查询容器。
