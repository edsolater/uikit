# Text

Text 表达文字，允许 Icon 等行内内容随文字排版并继承语气配色。默认使用原生 p 组织段落；需要行内语义或参与正常行内格式的片段使用 `inline` 选择 span，原生重要性使用 `strong` 选择 strong。Flex／Grid 直接子项由容器排列，放在同一排不构成添加 inline 的理由。段落的块级行为由浏览器提供。文字支持 Source，更新不重建根节点；组件结构查看沿公共 Marker 契约显示身份。

通常使用默认或快捷即可。需要其他明确的原生语义时，公共 `as` 是标签逃生入口。选择顺序为显式 as、strong、inline、默认 p；快捷为 false 或 undefined 时不启用，两快捷并用自然选择 strong。as 与两快捷都是普通创建配置，首次创建后标签固定，后续内容来源变化只更新内容。旧 block、p 和布尔 emphasis 字段不再提供。

`tone` 表达文字用途与语气：默认或 `normal` 为普通文字，`hint` 为辅助说明和操作提示，`warning` 为需要留意的信息，`result` 为结果内容。提示自行提供较小字号与柔和配色，调用方只需写 `tone="hint"`，不用另设字号或颜色。其他语气的字号继承父级，颜色继续按各自语气呈现；切换或清空 tone 会恢复对应默认。

`$small` 是高级外观逃生入口，覆盖当前实例的相对字号，不改变语气配色。与 hint 同时使用不会再次缩小；关闭或清空后恢复当前语气的默认字号，而非强制恢复普通文字。具体字号与主题材料归 `Text.style.ts`。

见[文字来源示例](examples/text-sources.tsx)和[字段辅助说明](../Input/examples/basic-usage.tsx)。
