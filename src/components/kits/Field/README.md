# Field · 关联字段标题与单个控件

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

Controller 的 id 是字段标识，不能作为命令调用。通用入口 `Field.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `label` | `string` | 提供默认可见标题。使用自定义 Label 时省略。 |
| `tooltip` | `JSXable` | 补充说明内容 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

Field 组织一个字段的标题、说明、控件和错误文字。传入 `label` 获得可见标题，也可以在内容中组合自定义 `Label`。

Field 为标题和一个控件提供共同身份。UIKit 的相应标题和控件默认从最近的 Field 读取这份身份，独立的字段各有自己的身份。需要固定身份时在 Field 提供 `id`。控件显式声明 `id` 时优先采用自己的声明，标题需要另行关联时可显式提供 `for`。

需要向原生或第三方控件交付身份时，通用函数式 `children` 可从 Field 的 Controller 解构 `id`。`ref` 与 `useController(Field)` 可取得同一个 Controller。`id` 是可持续读取的来源，字段身份变化时，标题与控件会跟随更新。

Field 作为一个信息单元提供块方向外边距。字段内部默认紧密排列，具体间距由 Field 组合的 Flex 决定。控件继续自行负责输入和校验，说明及错误文字的原生辅助属性关联由调用方声明。

见 [字段关联示例](examples/field-association.tsx) 与 [Input 字段示例](../Input/examples/basic-usage.tsx)。
