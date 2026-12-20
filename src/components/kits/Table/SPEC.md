Table 接收行列数量和按坐标取得内容的函数，负责二维布局、表格语义、格子交互、固定区域与虚拟渲染。尺寸测量、记忆、估计和稳定变化归 [StableCell](../StableCell/SPEC.md)。

[Database](../Database/SPEC.md) 的表格视图应直接使用 Table。Database 决定要显示哪些记录，Table 负责这些记录的列宽布局、滚动和渲染窗口内行列的按需挂载。

# 契约状态与加入时间

| 时间 | 事项 | 状态与依据 |
| --- | --- | --- |
| 2026-11-25 18:01:23（UTC+8） | 受控选择与吸附阴影入库 | 提交 `0dde831`；不代表首次提出或首次编写的时间。 |
| 2026-11-25 23:01:59（UTC+8） | 二维虚拟滚动、自然尺寸记忆、估计与锚点保持入库 | 提交 `958350d`。当时能力位于 Table、tableAxis 和 sizeMemory，尚无独立 StableCell。 |
| 2026-11-26 | 用户确定表格语义不绑定原生标签，尺寸能力归独立 StableCell | 已按本契约加入独立组件、Table 接入和 Grid/ARIA 布局；低开销调度已落实现，性能目标仍在验收。 |

下文为当前有效要求。现有实现使用 Grid 与 ARIA 组织表格，尺寸能力交给 StableCell，原生滚动继续由浏览器完成。功能检查和性能证据见 [实施详情](../../../../agents/运行方案/261126_Table低开销滚动_实施详情.md)；未达到的性能目标继续由 [Table 低开销滚动 Plan](../../../../docs/plans/261126_Table低开销滚动.md) 承接。

# 坐标与内容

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
- 记录字段、默认表头、合成列及选择记录的映射由 [Database](../Database/SPEC.md) 组织。直接使用 Table 可以按坐标生成矩阵，无须构造记录。

# 表格配置

`TableSettings` 供组合组件转交虚拟滚动和样式配置，例如 `tableSettings={{ virtual: { key: 'events' }, $stickyHeader: true }}`。直接使用 Table 时各项仍是 Table 的属性。表格配置不能覆盖行列数量、身份、内容渲染和选择回调。

# 语义与交互

- 肉眼能辨认表头、行、列，屏幕阅读器能识别表格及其行列关系。可使用 Grid 等布局并提供相应 ARIA 语义，不要求原生表格标签；用户倾向于采用更便于控制的非原生 table 布局。
- 虚拟化不得让辅助技术把当前窗口误认为完整数据；布局迁移必须保留完整行列身份、名称与必要的索引信息。
- `selectableColumns` 与 `onCellSelect` 共同启用可选格，通过固定声明接入鼠标点击和键盘激活，复用 `clickable` 的 Enter／空格处理，不把单元格改成 Button。资格关闭时退出激活监听和键盘导航，再启用仍使用同一节点。
- `cellSelection` 由调用方持有；回调交付行键、绝对行号和列键。`cellAriaLabel` 提供可访问名称，选择状态随受控值更新。
- `cellTitle` 提供原生提示，未提供或清空时不生成提示。切换布局不得丢失焦点、键盘行为或同 key 身份。

# 布局、样式与固定区域

- 普通表格的表头与正文共用 Grid 的 `fit-content` 轨道。短数值按内容占宽，长描述在理想阅读宽度处换行。`compact`、`auto`、`wide` 分别提供 8、24、40rem 的阅读空间。单行文字和有固有宽度的画布仍要完整显示，必要时由表格横向滚动。
- `$defaultColumnWidth` 指定整表默认档位，省略时为 `auto`。`$columnWidths` 的逐列声明优先，可选择档位或给出明确 CSS 宽度。例如整表选 `wide` 时，`$columnWidths={{ rate: 'compact', note: 'auto', id: '100px' }}` 仍让说明列使用 24rem 的理想阅读宽度。`$columnMinWidths` 以 CSS 像素指定下限。更新或清空来源应在原有格子上生效。
- 虚拟表格只挂载窗口内的格子。Table 按同样的宽度声明分配 StableCell 提供的内容自然宽度、不可压缩下限或离屏估计，再用同一结果确定 Grid 轨道、横向锚点和行高记忆条件。
- `$compact` 缩小单元格空间并保持正文单行；`$cellPadding` 覆盖统一内边距，省略使用默认值。
- `cellIntensity` 接收调用方计算的 0～1 强度，`null` 使用最低强度；Table 只负责着色，不解释业务分数或图表配色。
- Table 不假设承载页为白底，也不绘制实色卡片。表头和首列始终使用同一半透明表面蒙层及背景模糊，保留业务强度着色；`$tableSurfaceColor` 可传入 CSS 颜色字符串，经 Token.set 写入当前实例；省略或清空时引用主题承载面。吸附前后底色及模糊保持一致，只有方向阴影随吸附状态改变。不以背景取样或额外 JS 维持这层视觉。
- Table 的所有 Token 都通过所属组件的同名 `$` 配置字段提供实例覆盖。根配置提供 `$tableColumns`、`$tableRows`、`$tableCellPadding`、`$tableCellWhiteSpace`、`$tableCellFontSize`、`$maxHeight`、`$headerPosition`、`$headerTop`、`$firstPosition`、`$firstLeft`、`$cornerPosition` 和 `$tableSurfaceColor`。
- `$headerStyleConfig` 配置私有 TableHeader，`$cellStyleConfig` 配置私有 TableCell。两者都通过 StableCell 承载内容，共同提供 `$cellColumn`、`$cellRow`、`$tableColumnWidth`、`$tableColumnMinWidth`、`$tableCellIntensity` 和 `$background`。显式配置优先于内部提供的行列号、宽度和强度，清空后恢复内部计算。
- TableHeader 另外提供 `$effectiveHeaderPosition`、`$headerLeft`、`$headerLayer`、`$headerContainer`、`$headerShadow` 和 `$firstShadow`。TableCell 另外提供 `$weight`、`$bodyPosition`、`$bodyLeft`、`$bodyLayer`、`$bodyColor`、`$bodyContainer` 和 `$firstShadow`。格子覆盖绑定在格子自身，保持对本地状态声明的覆盖能力。阴影 Token 决定对应方向的形状，吸附状态控制透明度。
- `$maxHeight` 限制组件自身滚动容器，横纵滚动共用该容器。保留浏览器滚动条、惯性和键盘滚动，不以 JS 自造滚动替代。
- `$stickyHeader` 和 `$stickyFirstColumn` 默认关闭，分别固定表头与首列；交叉格可同时固定，恒定蒙层只保留一层，不重复叠加，仍保留强度着色。吸附定位立即生效，方向阴影以短过渡进入及退出。
- 固定格在实际吸附时显示对应方向的阴影，解除吸附后淡出。零偏移的新格沿用本表当前滚动位置的阴影透明度。具名 CSS scroll-state 分别查询本表和格子的状态，嵌套表格互不串扰。

# 与 StableCell 的交互

StableCell 独立负责自然测量、尺寸记录、IndexedDB 恢复、同类未知估计及尺寸变化过渡，具体约束只在其 SPEC 维护。Table 不再持有另一套测量、记忆或估计机制。

Table 向 StableCell 交付稳定内容身份、同类分组和影响布局的约束，取得可用于占位的尺寸结果及其变化。Table 将这些结果聚合为行高、列宽和完整累计坐标，维护行列对齐、滚动空间与当前阅读锚点。前方尺寸改变或记录前插时，当前阅读内容的屏幕位置应保持稳定。

单元格自身的自动生长与平滑尺寸变化属于 StableCell；Table 负责把变化后的尺寸协调到整张表，不把内容缩放变形或永久裁剪当作稳定。

普通模式的 Grid 轨道由内容自然布局决定，各格过渡不能让轨道持续振荡。虚拟模式继续使用记录尺寸组织轨道、占位和阅读锚点。

# 二维虚拟渲染与调度

- `virtual={{ key }}` 提供跨挂载的表格身份并启用二维虚拟渲染。传入完整行列数，Table 控制内容挂载。
- 行列窗口保留完整滚动范围，首列常驻；首行、末行和末列均可到达。关闭虚拟模式恢复完整渲染。
- 在数据范围内，视口上下和左右各预留至少一个视口，按各轴滚动速度向该轴两端增加相同的余量，额外距离最多为一个视口。内容与单元格共用窗口。离屏延迟回收，挂载量不能随已滚动距离持续增长。
- 原生滚动期间移动已发布的内容。新的行列坐标、渲染结果、格子样式与尺寸变化保留到停稳后的发布机会。已经准备的格子仍可阅读；拖到尚未准备的区域时允许该区暂缺，停稳后先交付可见行列。
- 表头和业务行各有可暂停的工作。两次实际提交之间让浏览器处理输入，复查滚动状态和最新窗口。停稳后仍有效的业务项从检查点继续，已退出的项取消。现有格子的焦点和独立子组件自己的交互保留。
- 只有当前作用域可以发布迟到结果。关闭虚拟模式恢复普通表格；卸载取消待办并释放观察。StableCell 在滚动中合并观察，停稳后核对布局作用域，再发布尺寸与阅读锚点。
- 在 1000 条记录、名称列及 100 个指标列的实际生产页验收滚动。120Hz 指原生移动期间的真实呈现；停稳后的补齐、静止时的数据更新与卸载分别记录。命令与证据见[正式性能测试](../../../../tests/performance/table/README.md)。
