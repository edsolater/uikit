# Table 内部架构

Table 接收行列数量、身份和按坐标取内容的函数，输出带有表格语义的二维 Grid。查调用方式和可观察行为见 [README.md](README.md)。查文件归属、运行链和修改位置从本文进入。跨组件关系见 [UI Kit 架构](../../../../Architecture.md)。

## 源码目录

从 [Component.tsx](Component.tsx) 看实例怎样建立和连接各项能力。定位某个行为时，按下表进入持有相应信息的文件。

| 文件 | 职责与修改入口 |
| --- | --- |
| [Component.tsx](Component.tsx) | 定义公开组件，连接调度、坐标、布局、挂载与渲染，组织表头和正文的 Grid 结构。`settingsToProps` 将组合组件传来的配置归并为 `virtual` 和 `$styleConfig`。 |
| [props.ts](props.ts) | 定义 Kit 属性协议和控制器。查行列输入、内容回调和选择事件看 `TableProps`，查组合组件可转交的配置看 `TableSettings`。 |
| [styles.ts](styles.ts) | 定义表格、表头和正文格的样式配置、Token 与 CSS 规则，管理阅读宽度档位、固定区域、吸附阴影和强度着色。 |
| [coordinates.ts](coordinates.ts) | `createRowKeys` 优先使用显式行键，按出现次序区分重复身份，缺省时按位置标识。`createCoordinates` 分开维护最新输入、待发布顺序和已显示坐标。 |
| [column-layout.ts](column-layout.ts) | `createColumnLayout` 统一解析默认列宽、单列覆盖和下限。`allocateColumnWidth` 结合内容尺寸和轨道约束分配虚拟列宽，`createGridStyle` 生成完整行列轨道。 |
| [geometry.ts](geometry.ts) | `createSizeScope` 确定尺寸记忆的适用范围，`retainMeasurements` 通知 StableCell 保留哪些身份。`createGeometry` 根据尺寸结果建立整表的横纵坐标轴。 |
| [axis.ts](axis.ts) | `createAxis` 将单轴尺寸累加为起点和末端坐标，用二分查找把像素位置换成索引。窗口和滚动锚点共用这一算法。 |
| [viewport.ts](viewport.ts) | `createViewport` 为每个实例保存独立的视口读数。`observeLayout` 观察宿主和 Grid，合并浏览器尺寸通知并在卸载时取消观察。`measureViewport` 扣除固定区域的遮挡，计算可见宽高。 |
| [scroll.ts](scroll.ts) | `createScrollEvents` 处理原生滚动和停稳。`resolveAnchorOffset` 计算新偏移，`preserveScrollAnchor` 在轨道更新前后读取和恢复阅读位置。 |
| [virtual-window.ts](virtual-window.ts) | `syncMounts` 在普通模式下挂载整表，在虚拟模式下请求规划。`resolveWindow` 从坐标轴和视口计算可见范围与预先挂载范围。`planWindow` 安排行列身份退场、坐标发布和窗口任务的先后顺序。 |
| [mounts.ts](mounts.ts) | 持有已挂载的行、表头和各行的列键。整表挂载查 `mountAll`，失效身份退场查 `retireMissing`，窗口成员变化和离屏焦点保留查 `windowMembers`。 |
| [work-scheduler.ts](work-scheduler.ts) | 管理每张表的待办任务和已发布内容，按优先级执行、暂停、续做或取消工作。 |
| [renderer.tsx](renderer.tsx) | 定义内部表头和正文格。`renderHeader`、`renderRow`、`renderCell` 将已挂载身份映射到坐标，按需取内容并提供无障碍属性。`selectCell` 根据最新行列确认点击目标。 |

## 运行链

### 从记录到单元格，再回到记录

[Component.tsx](../Database/Component.tsx) 的 `renderTableView` 将字段和记录映射为行列数量、身份与渲染回调。`coordinates.ts` 建立行列索引。`renderer.tsx` 根据挂载结果调用外部传入的 `renderCell(row, column)`。直接生成矩阵时，调用方可以自行提供坐标回调，省去记录映射。

点击或键盘激活时，画面可能仍显示重排前的行。此时 `renderer.tsx` 中的 `selectCell` 用显示节点的行键查找最新行号，核对列是否仍存在且可选。Table 返回行键、行号和列键，Database 再按行号取出原始记录。字段收集、记录格式化、数据集标题与视图切换由 Database 组织。

### 虚拟表格滚动后如何补齐画面

1. 原生滚动开始后，`scroll.ts` 中的 `createScrollEvents` 通知调度器暂停发布。浏览器继续移动已有画面。收到 `scrollend` 后，Table 读取位置、更新预留距离，恢复调度和尺寸测量。
2. 调度器请求 `virtual-window.ts` 中的 `planWindow` 重新规划。若行列顺序改变，先由挂载模块退出失效身份，再成对发布行列顺序。新坐标生效后重新规划窗口。
3. [StableCell](../StableCell/README.md) 负责自然测量、尺寸记忆和估计。Table 结合列宽约束和浏览器解析的轨道宽度取得行高与列宽，建立完整坐标轴。离屏格没有 DOM 时，Grid 仍按完整轨道保留滚动空间。
4. `resolveWindow` 用两条轴定位可见行列。首次实测前先挂载样本，实测后扩大到视口及周围区域。`mounts.ts` 生成挂载任务，`work-scheduler.ts` 优先交付可见内容。尺寸变化后，Table 按原有行列身份和偏移恢复阅读位置。

每张表只让当前优先项预约一次浏览器执行机会。每次发布前通过 `scheduler.yield()` 给浏览器处理输入的机会，随后核对取消状态、滚动状态和是否需要重规划。只有预留表头与预留正文还会使用 FNKit 的 `canContinue()` 等待空闲。窗口重算后仍居首位的同键同类任务接续最新动作，其余任务按新顺序从已挂载的进度继续。可见任务和预留任务的键分开，预留中的格子进入视口后可以直接安排可见任务。

固定格的表面蒙层保持恒定。表头和正文首列各用一个伪元素显示阴影，交叉格另用一个装饰节点显示横向阴影。具名容器的吸附查询在阴影规则地址控制可见性、透明度和过渡延迟。零偏移的新格通过本表滚动查询与偏移查询提前取得透明度，吸附快照到达后即可显示。阴影形状由当前格的 Token 决定。

坐标来源只随虚拟模式的开关切换。`createCoordinates` 用 `createMemo` 单独跟踪这个布尔值，避免仅替换样式配置就在滚动中重建索引、改写已显示格子的 ARIA 属性。

## 格子、列宽与预留范围

[renderer.tsx](renderer.tsx) 中的 TableHeader 和 TableCell 都用 [StableCell](../StableCell/Architecture.md) 承载内容。TableCell 通过 selectableCell 绑定点击，并复用 clickable 的 clickFromKeyboard 处理 Enter 和空格，保留正文格语义。表头与首列通过具名 CSS scroll-state 查询各自的吸附状态，无需采样背景或用脚本绘制蒙层。

表头和正文格通过 `$column` 交付绝对列号，行通过 `declareTokenStyles` 提供绝对行号供正文格继承。表头行默认占第 1 行。格子直接提供 `table-first-column`，正文格另给出 `table-intensity-enabled`。强度存在时包括 0 和 null，缺省时为 0。格子的样式配置仍可覆盖轨道和强度数值。ARIA 索引和 `data-intensity` 随同一来源更新。

普通模式由 Grid 的 fit-content 轨道安排表头和正文。虚拟模式把稳定身份、同类分组与布局约束交给 StableCell，按自然宽度、不可压缩下限和估计值分配列宽。轨道、横向锚点与行高记忆共用分配结果。Table 汇总行列坐标，不另存一套自然尺寸。

在数据范围内，窗口向上下左右各预留一个视口。同一轴两端按滚动速度等量增加预留，最多各增加一个视口。格子与内容共用窗口。滚动期间 StableCell 合并观察结果，停稳后核对作用域再更新尺寸。调度器在提交之间复查滚动和窗口，仍有效的任务接续执行，失效任务取消。

## 公开入口与内部依赖

[组件出口](../../index.ts) 经 [包入口](../../../index.ts) 公开 `Table`、`TableProps`、`TableController`、`TableSettings`、`TableStyleConfig` 和 `TableColumnWidthPreset`。

Database 在 UIKit 内部复用 `settingsToProps`。该函数、内部表头和正文格、坐标轴、挂载集合与调度器均未从包入口导出。Table 可以独立使用，内部模块不依赖 Database 或 Json。

## 示例与验证位置

| 文件 | 验证或演示的内容 |
| --- | --- |
| [examples/record-table.tsx](examples/record-table.tsx) | 对照 Database 组织记录和 Table 直接生成大矩阵的两种调用。 |
| [Component.browser.test.tsx](Component.browser.test.tsx) | 直接坐标渲染，以及通过 Database 验证的列变化、节点复用、宽度、吸附和键盘选择。 |
| [Table.virtual.browser.test.tsx](Table.virtual.browser.test.tsx) | 首屏补齐、尺寸变化、阅读锚点、离屏焦点与节点回收。 |
| [Table.scroll.browser.test.tsx](Table.scroll.browser.test.tsx) | 滚动中暂停发布、停稳后交付最新输入，以及重排过程中点击取得的记录。 |
| [work-scheduler.browser.test.ts](work-scheduler.browser.test.ts) | 任务从检查点继续、过期工作取消与卸载后停止提交。 |

大表滚动性能的测试入口和取证方法见[性能测试说明](../../../../tests/performance/table/README.md)。
