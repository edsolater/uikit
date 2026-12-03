# FormField

FormField 组织一个字段的标题、说明、控件和错误文字。它为 Label 与单个控件提供同一身份，使用方组织内容即可，无需分别填写 `for` 与控件 `id`；需要固定身份时只给 FormField 提供 `id`。

字段内部默认紧密排列，由 FormField 内的 Flow 采用 `compact` 语义。具体空间材料归 Flow 样式，业务无需逐项设置 gap；多个字段由外层默认 Flow 组织，组内关系比组间更紧密。控件仍自行承担输入与校验状态，说明和错误通过原生辅助属性关联，不由排列组件推断。

见 [Input 字段示例](../Input/examples/basic-usage.tsx)。
