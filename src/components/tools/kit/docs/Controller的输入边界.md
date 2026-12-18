# controller.props 读写哪一层的 Props？

**`controller.props(key)` 只读写定义者 Props，即当前组件对外声明的输入。** 字段名由组件的输入契约确定，能否写入由[字段权限](Controller的写入权限.md)决定。调用方这次[省略的可控字段](省略字段的首次写入.md)也属于这个契约。

消费者 Props 是 Piv 等下游在消费这些输入时使用的属性。展开 `shadowProps`、应用 Plugin、合并或转换属性都属于消费端。Controller 无需知道某个字段在下游是否累加，也无需从消费结果反推应该修改哪个来源。

## 以 class 为例

假设调用方给同一个组件传入 `class={className}` 和 `shadowProps={{ class: 'rounded' }}`，其中 `className` 是值为 `'active'` 的可写 State。

| 操作 | 定义者 Props 上的含义 |
| --- | --- |
| `controller.props('class')` | 取得本实例 `class` 输入的字段对象，初次读取为 `'active'` |
| `controller.props('class').set('disabled')` | 按[字段代理的转接规则](已有State的写入语义.md)把写入交给 `className`，不改写 `shadowProps` 中的 `class` |

`shadowProps` 作为输入字段本身，与它展开后提供的 `class` 是两件事。即使调用方只通过 `shadowProps` 或 Plugin 提供了类名，消费端取得的类名也不会因此成为本层 `class` 的直接输入。最终使用哪些类名由消费端决定。

## 当前实现与设计边界

[createKitProps](../createKitProps.ts) 分别交付本层输入与解析后的消费视图。[字段控制](../../createPropsController.ts) 在本层选择写入目标，消费视图另行组合各层贡献。
