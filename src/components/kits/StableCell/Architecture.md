# StableCell 内部架构

使用要求见 [README](README.md)。整表如何使用尺寸见 [Table 架构](../Table/Architecture.md)。

## 文件与职责

- [StableCell.tsx](StableCell.tsx) 连接内容、尺寸记忆和加载占位。独立实例创建自己的记忆对象，共享布局传入同一个对象。
- [StableCell.prop.ts](StableCell.prop.ts) 定义身份、作用域和实例输入。[StableCell.style.ts](StableCell.style.ts) 管理宽高配置与容器样式。
- [stableCellMemory.ts](stableCellMemory.ts) 负责观察、测量、估计、记录和过渡。公开入口为 createStableCellMemory。
- [独立示例](examples/stable-cell.tsx) 展示调用方式。[浏览器测试](StableCell.browser.test.tsx) 验证独立使用时的实际尺寸变化。

## 从内容变化到空间过渡

1. 组件按身份和布局作用域登记外框与内容。内容、属性和尺寸变化由观察器合并，滚动暂停期间保留待测项。
2. measureCell 分批测量自然宽度、不可压缩下限和分配宽度下的高度。首次字体校准后先发布首批结果，后续按批通知布局消费者。
3. 布局更新后，animateResizedCells 先读受影响外框的终点，再启动过渡。列宽变化可能影响多行，单纯高度变化只需核对相关行和待测格。卸载时解除观察并取消过期动画。

## 尺寸记录

尺寸记忆通过[普通对象记录工具](../../../capabilities/sizeMemory/sizeMemory.ts)批量写入和恢复 IndexedDB。恢复时排除已实测或已遗忘的身份。临时卸载只结束本次观察，消费者通知身份退出后才移除其尺寸贡献。
