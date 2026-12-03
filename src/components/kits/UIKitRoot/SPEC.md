# UIKitRoot

UIKitRoot 统一接入 UIKit 应用所需的根上下文、基础样式和默认主题。业务只需渲染 `<UIKitRoot><App /></UIKitRoot>`，无需手写 HTML 样式宿主或调用样式挂载。Root 不包含业务页面，内容由调用方提供。

## 真实根与实例上下文

Kit 创建 UIKitRoot 的组件身份，模板以 Block 为唯一真实根，公共节点输入与 children 交给该节点。Block 保留自身身份和首尾 margin 裁切，没有额外 DOM 包装。

每个 UIKitRoot 实例在核心中创建独立的 `{ isRoot: true }`，由 KitContextRoot 提供给后代。兄弟或嵌套 Root 不共享上下文节点，祖先查询在当前根终止；内层结束后恢复外层上下文。组件不提前求值 children，根提供者先于子内容创建。

## 样式接入与文档生命周期

UIKitRoot 静态导入 `uikit-root.css → reset.css`，组件模块的静态样式先登记到 Style System。核心在读取子内容前调用 `cssRoot.mount({ createHost: true })`，同步提交当前规则。

CSSRoot 持有文档级共享样式投影：没有宿主时先编译成功，再在 head 创建 `style#css-root`；已有有效宿主时复用并保留前缀。多个 Root 不创建重复宿主；Root 卸载不删除文档级节点或样式。编译失败不创建空宿主、不覆盖既有成功结果；同名非 style 节点或没有可用样式表的既有宿主明确报错。

## 默认外观

根自身具有最小视口高度、默认字体、行高、中西文排版、正文颜色、背景和色彩方案。规则只消费根自身的样式，不通过后代标签重写子组件，不统一添加裸控件皮肤、滚动条或过渡。内容组件继续拥有自己的必要外观和状态。

颜色来源仍是 Style System 的独立材料，明暗模式由文档根 `data-theme` 决定，UIKitRoot 不提供另一套局部主题引擎。
