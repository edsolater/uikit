# 意图

Database 负责数据管理。搜索、筛选决定哪些记录进入结果集，同一份结果可以用不同视图呈现。选用表格视图时，Database 应直接使用 [Table](../Table/SPEC.md)，提供要展示的记录和列。实际列宽、滚动及窗口内行列的按需渲染由 Table 负责。

# 当前实现

Database 目前仅提供表格展示，自行用 Grid 与 Subgrid 排列表头和记录，尚未接入 Table，也没有搜索或筛选入口。

写同组信息时，只声明每列的表头、内容和可选的阅读宽度倾向。Database 从这份列定义取得列数，用同一组轨道对齐表头和每条记录，并根据内容分配宽度。增加一列只修改列定义。短数字按需占宽，长描述可以获得更多阅读空间，业务代码无需为每列填具体长度。

# 列与记录

`columns` 和 `data` 都接受 Source。列定义的顺序同时决定表头与每条记录的顺序。用 `title` 声明表头，通过 `render(row, index)` 生成内容。记录清空后保留表头，列定义清空后收起表格。

`caption` 接受 Source，适合放同组定义或说明。它在表头上方横跨全部列，在列已有的空间内换行。窄容器优先使用可用空间，列内容放不下时在 Database 内横向滚动。

# 宽度

- `auto` 按同列内容分配通常的阅读空间，省略宽度时使用这一档。
- `compact` 提供较小的理想上限，适合简短标签和数值。
- `wide` 提供较大的理想上限，适合长描述。

在 Database 上用 `$defaultItemWidth` 设置整组默认宽度，在列定义中用 `$width` 覆盖单列。两处都接受三档字面值或 Source。单列显式传 `auto` 时也会覆盖整组宽度。短内容按需占宽，实际宽度还受容器和可折行位置影响。

首版由 Grid 计算轨道，表头与数据行通过 Subgrid 共享这些轨道。Database 根据 Source 生成列模板，通过组件自己的 CSS variable 交给 Grid。各档理想上限由组件样式维护，可随实际使用调整。

# 用法

```tsx
const defaultItemWidth = createState<DatabaseWidth>('auto')
<Database
  $defaultItemWidth={defaultItemWidth}
  caption="同一背景下比较各个阈值"
  data={records}
  columns={[
    { title: '事件描述', render: row => row.description },
    {
      title: '触发率',
      render: row => <Percent numerator={row.triggered} denominator={row.total} />,
      $width: 'compact',
    },
  ]}
/>
```

更新 `defaultItemWidth` 会调整事件描述列的阅读空间。触发率列使用自己的 `compact`。
