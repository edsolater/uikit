# SelectInput · 搜索并选择一项

[组件实现](./SelectInput.tsx) · [输入声明](./SelectInput.prop.ts)

## Command

| 调用或地址 | 作用 |
| --- | --- |
| `runCommand('SelectInput.query', [query])` | 提供 `onQuery` 后可用，直接调用回调 |
| `runCommand('SelectInput.select', [option])` | 由必填回调 `onSelect` 登记，直接调用回调 |
| `runCommand('SelectInput.close')` | 提供 `onClose` 后可用，直接调用回调 |

通用入口 `SelectInput.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `value` 必填 | `string` | 当前选中的值。 |
| `options` 必填 | `SelectInputOption[]` | 候选项。 |
| `tags` | `SelectInputTag[]` | 已选值的附加说明，最多显示前三项。 |
| `message` | `string` | 选项面板中的提示 |
| `searchable` | `boolean` | 默认可输入搜索。false 时仅选择，不展示无效的搜索入口。 |
| `pagination` | `SelectInputPagination` | 选项分页配置 |
| `onQuery` | `((query: string) => void)` | 可搜索时交付查询。只读选择模式不调用。 |
| `onSelect` 必填 | `(option: SelectInputOption) => void` | 接收选中项。 |
| `onClose` | `(() => void)` | 关闭选项面板时通知调用方。 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

[样式内部使用](./SelectInput.style.ts)的 Token 有 `optionsOpen`、`optionSelected`。
