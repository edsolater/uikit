# Table · 按坐标呈现二维表格

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts) · [内部结构](./Architecture.md)

## Command

| 调用或地址 | 作用 |
| --- | --- |
| `runCommand('Table.cellSelect', [cell])` | 提供 `onCellSelect` 后可用，直接调用回调 |

通用入口 `Table.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `rowCount` 必填 | `number` | 数据行数。 |
| `columnCount` 必填 | `number` | 列数。 |
| `rowKey` | `((index: number) => string)` | 默认按位置识别。可重排的行列由上层提供稳定身份。 |
| `rowIdentity` | `((index: number) => unknown)` | 没有显式行键时，按身份值和出现次序复用行。 |
| `columnKey` | `((index: number) => TableColumnKey)` | 识别同一列。 |
| `renderHeader` | `((column: number) => JSXable)` | 生成表头。 |
| `renderCell` 必填 | `(row: number, column: number) => JSXable` | 按行列位置生成单元格。 |
| `cellTitle` | `((row: number, column: number) => string \| undefined)` | 提供单元格提示。 |
| `cellIntensity` | `((row: number, column: number) => number \| null \| undefined)` | 设置单元格的着色强度。 |
| `cellAriaLabel` | `((row: number, column: number) => string \| undefined)` | 为单元格提供无障碍名称。 |
| `selectableColumns` | `TableColumnKey[]` | 允许选择单元格的列 |
| `cellSelection` | `TableCellSelection` | 当前选中的单元格 |
| `onCellSelect` | `((cell: TableCellSelection & { rowKey: string; }) => void)` | 接收选中的单元格。 |
| `virtual` | `{ key: string; }` | 配置虚拟渲染及其标识 |

样式配置可直接写成 `$compact`、`$cellPadding`、`$tableSurfaceColor`、`$defaultColumnWidth`、`$columnWidths`、`$columnMinWidths`、`$stickyHeader`、`$stickyFirstColumn`、`$maxHeight`、`$cellStyleConfig`、`$headerStyleConfig`、`$tableColumns`、`$tableRows`、`$tableCellPadding`、`$tableCellWhiteSpace`、`$tableCellFontSize`、`$headerPosition`、`$headerTop`、`$firstPosition`、`$firstLeft`、`$cornerPosition`。

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

[样式内部使用](./styles.ts)的 Token 有 `surfaceColor`、`gridColumns`、`gridRows`、`cellPadding`、`cellWhiteSpace`、`cellFontSize`、`columnWidthToken`、`columnMinWidthToken`、`cellIntensity`、`cellColumn`、`cellRow`、`maxHeight`、`headerPosition`、`headerTop`、`firstPosition`、`firstLeft`、`cornerPosition`、`isFirstColumn`、`isIntensityEnabled`、`background`、`weight`、`bodyPosition`、`bodyLeft`、`bodyLayer`、`bodyColor`、`bodyContainer`、`effectiveHeaderPosition`、`headerLeft`、`headerLayer`、`headerContainer`、`shadowLeft`、`overlayContent`、`headerShadow`、`firstShadow`。

调用方给出行列数量和每个坐标的内容，就能展示一张表。需要跨重排跟踪同一条记录时，调用方再提供稳定身份。调用方无需预量每一格、计算可见范围或在内容变化后手动纠正滚动位置。

以下要求按用户看到的结果验收。更换布局、测量或调度方式后，仍须用相同场景核对。

## Table 让人能对照行列，连续阅读

| 场景 | 通过条件 |
| --- | --- |
| 阅读和横纵滚动 | 表头与正文同列对齐，同一行的格子上下边界一致。启用固定表头或首列后，滚动时仍能看出数据对应的标题和行。辅助技术能识别整表规模和格子的实际位置。 |
| 内容变长、变短或可用宽度改变 | 能换行的内容按列宽排版，不能压缩的内容可通过横向滚动看全。一个格子撑高整行时，同行格在变化过程中也要对齐，最终完整显示内容，行高不能持续振荡。 |
| 阅读位置之前插入记录或尺寸变化 | 原来正在看的行列仍存在且有稳定身份时，保持其相对视口的位置，避免读者重新寻找。 |
| 虚拟模式浏览大表 | 无须先生成整表内容就能开始阅读，末行末列可达。往返滚动后，保留的格子数量不能随浏览距离一直增长。 |
| 快速滚动后停下 | 已有内容随滚动移动，不能错位到其他行或列。远跳到未准备的区域允许暂时缺内容，停下后优先补齐当前视口，过期结果不能覆盖最新内容。 |

滚动流畅度需在[正式性能场景](../../../../tests/performance/table/README.md)单独验收。目标是在真实 120Hz 输出下，原生滚动期间每个应呈现的刷新槽均完整呈现。功能测试或无头运行通过都不能证明该目标已达到。

## TableCell 让人看清并选对一个正文格

TableCell 是 Table 内部的正文格。调用方通过 Table 提供内容和交互，无需自行创建 TableCell。表头另由 TableHeader 承担。

- **看对内容。** 正文、提示、强度着色、可访问名称和选中状态都应对应同一行列。重排或复用后不能残留另一格的信息。
- **选对记录。** 可选格支持点击、Enter 和空格。即使画面尚未跟上重排，也要按所见格子的身份返回当前行号、行键和列键。行列已删除或该列已不可选时，不触发选择。选中状态以调用方提供的值为准。
- **保留操作位置。** 同一格仍有键盘焦点时，滚出视口不能让焦点丢失。焦点离开后，离屏格可以正常回收。

单格如何占位、随内容伸缩和复用尺寸，见 [StableCell 的基本要求](../StableCell/README.md)。Table 负责把各格的尺寸协调成整行、整列的位置和大小。

验收分别见[布局与选择](Component.browser.test.tsx)、[滚动中更新与重排](Table.scroll.browser.test.tsx)、[行高变化、阅读位置与焦点](Table.virtual.browser.test.tsx)。另见[当前实现](Architecture.md)和[沿革与验收记录](../../../../docs/项目要点历史记录.md#2026-11-26-table-与-stablecell)。

## 与 Database 的分工

[Database](../Database/README.md) 的表格视图应直接使用 Table。Database 决定要显示哪些记录，Table 负责这些记录的列宽布局、滚动和渲染窗口内行列的按需挂载。

## 坐标与内容

```tsx
<Table
  rowCount={9}
  columnCount={9}
  renderCell={(row, column) => (row + 1) * (column + 1)}
/>
```

- `rowCount` 是正文行数，`columnCount` 是列数，均支持 Source。表头可选，提供 `renderHeader(column)` 才占用一行。
- `renderCell(row, column)` 使用整张表内从零开始的绝对坐标。虚拟表格只请求挂载范围内的内容。
- `rowKey(index)` 和 `columnKey(index)` 可指定用于复用节点和尺寸的稳定身份。默认按位置标识。提供 `rowIdentity(index)` 时，Table 按身份值和出现次序区分重复行。显式唯一的 `rowKey` 优先。
- 记录字段、默认表头、合成列及选择记录的映射由 [Database](../Database/README.md) 组织。直接使用 Table 可以按坐标生成矩阵，无须构造记录。

## 表格配置

`TableSettings` 供组合组件转交虚拟滚动和样式配置，例如 `tableSettings={{ virtual: { key: 'events' }, $stickyHeader: true }}`。直接使用 Table 时各项仍是 Table 的属性。表格配置不能覆盖行列数量、身份、内容渲染和选择回调。

## 语义与交互

- 肉眼能辨认表头、行、列，屏幕阅读器能识别表格及其行列关系。表格语义不依赖特定标签。
- 虚拟化不得让辅助技术把当前窗口误认为完整数据；布局迁移必须保留完整行列身份、名称与必要的索引信息。
- `selectableColumns` 与 `onCellSelect` 共同启用可选格。关闭选择后，格子退出键盘导航且不再响应选择操作，重新启用时保留原节点。
- `cellSelection` 由调用方持有；回调交付行键、绝对行号和列键。`cellAriaLabel` 提供可访问名称，选择状态随受控值更新。
- `cellTitle` 提供原生提示，未提供或清空时不生成提示。切换布局不得丢失焦点、键盘行为或同 key 身份。

## 布局、样式与固定区域

- 普通表格的表头与正文共用列宽。短数值按内容占宽，长描述在理想阅读宽度处换行。`compact`、`auto`、`wide` 分别提供 8、24、40rem 的阅读空间。单行文字和有固有宽度的画布仍要完整显示，必要时由表格横向滚动。
- `$defaultColumnWidth` 指定整表默认档位，省略时为 `auto`。`$columnWidths` 的逐列声明优先，可选择档位或给出明确 CSS 宽度。例如整表选 `wide` 时，`$columnWidths={{ rate: 'compact', note: 'auto', id: '100px' }}` 仍让说明列使用 24rem 的理想阅读宽度。`$columnMinWidths` 以 CSS 像素指定下限。更新或清空来源应在原有格子上生效。
- 虚拟模式沿用普通表格的列宽配置。离屏格回到视口时，仍与表头及同列正文对齐。
- `$compact` 缩小单元格空间并保持正文单行；`$cellPadding` 覆盖统一内边距，省略使用默认值。
- `cellIntensity` 接收调用方计算的 0～1 强度，`null` 使用最低强度；Table 只负责着色，不解释业务分数或图表配色。
- Table 不假设承载页为白底，也不绘制实色卡片。表头和首列始终使用同一半透明表面蒙层及背景模糊，保留业务强度着色；`$tableSurfaceColor` 可传入 CSS 颜色字符串，只影响当前实例；省略或清空时引用主题承载面。吸附前后底色及模糊保持一致，只有方向阴影随吸附状态改变。
- Table 负责提供首列身份和强度是否存在。根配置提供 `$tableColumns`、`$tableRows`、`$tableCellPadding`、`$tableCellWhiteSpace`、`$tableCellFontSize`、`$maxHeight`、`$headerPosition`、`$headerTop`、`$firstPosition`、`$firstLeft`、`$cornerPosition` 和 `$tableSurfaceColor`，用于覆盖对应实例的样式值。
- `$headerStyleConfig` 配置私有 TableHeader，`$cellStyleConfig` 配置私有 TableCell。两者共同提供 `$cellColumn`、`$cellRow`、`$tableColumnWidth`、`$tableColumnMinWidth`、`$tableCellIntensity` 和 `$background`。显式配置优先于内部提供的行列号、宽度和强度，清空后恢复内部计算。
- TableHeader 另外提供 `$effectiveHeaderPosition`、`$headerLeft`、`$headerLayer`、`$headerContainer`、`$headerShadow` 和 `$firstShadow`。TableCell 另外提供 `$weight`、`$bodyPosition`、`$bodyLeft`、`$bodyLayer`、`$bodyColor`、`$bodyContainer` 和 `$firstShadow`。格子覆盖绑定在格子自身，保持对本地状态声明的覆盖能力。阴影 Token 决定对应方向的形状，吸附状态控制透明度。
- `$maxHeight` 限制组件自身滚动容器，横纵滚动共用该容器。保留浏览器滚动条、惯性和键盘滚动，不以 JS 自造滚动替代。
- `$stickyHeader` 和 `$stickyFirstColumn` 默认关闭，分别固定表头与首列；交叉格可同时固定，恒定蒙层只保留一层，不重复叠加，仍保留强度着色。吸附定位立即生效，方向阴影以短过渡进入及退出。
- 固定格在实际吸附时显示对应方向的阴影，解除吸附后淡出。零偏移的新格沿用本表当前滚动位置的阴影透明度。嵌套表格互不串扰。

## 二维虚拟渲染

- `virtual={{ key }}` 提供跨挂载的表格身份并启用二维虚拟渲染。传入完整行列数，Table 控制内容挂载。
- 行列窗口保留完整滚动范围，首列常驻；首行、末行和末列均可到达。关闭虚拟模式恢复完整渲染。
- 离屏格可延迟回收。焦点仍在格内时保留该格及其交互状态。
- 原生滚动期间移动已发布的内容。新的行列坐标、渲染结果、格子样式与尺寸变化保留到停稳后的发布机会。已经准备的格子仍可阅读；拖到尚未准备的区域时允许该区暂缺，停稳后先交付可见行列。
- 更新期间保留独立子组件的交互。切换表格身份或卸载后，旧任务不能再改变当前表格。
- 在 1000 条记录、名称列及 100 个指标列的实际生产页验收滚动。120Hz 指原生移动期间的真实呈现；停稳后的补齐、静止时的数据更新与卸载分别记录。命令与证据见[正式性能测试](../../../../tests/performance/table/README.md)。
