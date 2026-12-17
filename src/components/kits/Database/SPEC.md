# 意图

Database 管理同一组记录的展示方式。表格视图直接使用 [Table](../Table/SPEC.md)，由 Table 负责列宽、滚动与单元格渲染。JSON 视图将当前记录直接交给 [Json](../Json/SPEC.md)。

# 标题归属

Database 通过 Content 组织自己的标题、控件和当前视图。`title` 标识整组数据。标题层级从所在内容结构自动取得。页面仍可拥有描述外层主题的独立标题。

`description` 说明整组记录的背景或统计口径。有标题时由 Heading 展示说明，省略标题时由 Description 独立展示。Database 通过 `aria-describedby` 关联这份说明。标题和说明位于控件上方，切换视图时保留，表格横向滚动时保持原位。

# 视图

省略 `views` 时只显示表格。传入 `views={['json', 'table']}` 时显示切换标签。只有一种视图时隐藏标签。初次显示 `defaultView` 指定的可用视图，未指定或不可用时取第一项。切换由组件实例管理。

Json 只接收原始记录，表格的列渲染器、合成列和数字格式不影响 JSON 内容。

# 列与记录

`columns` 和 `data` 都接受 Source。列定义的顺序同时决定表头与每条记录的顺序。用 `title` 声明表头，通过 `render(row, index)` 生成内容。记录清空后保留表头，列定义清空后收起表格。

只解释某列的内容放在该列的 `title` 中。

省略 `columns` 时，Database 以 `keys` 指定字段及顺序，未提供 `keys` 时采用第一条记录的可枚举字符串字段。默认以字段名作为表头、以字段值作为内容。`renderParts.tableHead` 可指定表头，`renderParts.tableCell` 接收字段值、列键、原始记录与绝对行号。合成列没有对应字段时，字段值为 `undefined`。

Database 把记录和列映射成坐标。重复字段键只保留第一次出现的位置。可用 `rowKey(row)` 描述记录的唯一身份，例如同一条记录重新请求后对象引用发生变化，仍可按业务编号识别。省略时由 Table 管理节点复用。

`selectableColumns` 指定允许选择的列，`cellSelection` 由调用方持有。Table 校验选择资格并返回当前坐标，Database 按行号取出对应的记录，将原始记录、当前行号和列键交给 `onCellSelect`。提示、无障碍名称与着色强度分别通过 `cellTitle`、`cellAriaLabel`、`cellIntensity` 按列提供。

# 表格配置

`tableSettings` 使用 [Table](../Table/SPEC.md) 公开的 `TableSettings`。Database 只把配置交给 Table，行列数量、内容和记录回调仍由 Database 提供。配置中的 `$columnWidths` 按字段键指定宽度，使用 `columns` 时按从零开始的列序号指定。

# 用法

```tsx
const defaultColumnWidth = createState<TableColumnWidthPreset>('auto')
<Database
  tableSettings={{
    $defaultColumnWidth: defaultColumnWidth,
    $columnWidths: { 1: 'compact' },
  }}
  title="阈值比较"
  description="同一背景下比较各个阈值"
  data={records}
  columns={[
    { title: '事件描述', render: row => row.description },
    {
      title: '触发率',
      render: row => <Percent numerator={row.triggered} denominator={row.total} />,
    },
  ]}
/>
```

更新 `defaultColumnWidth` 会调整事件描述列的阅读空间。触发率列使用自己的 `compact`。
