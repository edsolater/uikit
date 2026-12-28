# UIKitRoot · 接入 UIKit 应用根

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

组件没有专用命令。通用入口 `props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

仅接收 [Kit 公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

[样式内部使用](./styles.ts)的 Token 有 `uikitRootColorScheme`。

UIKitRoot 统一接入 UIKit 应用所需的根上下文、基础样式和默认主题。业务只需渲染 `<UIKitRoot><App /></UIKitRoot>`，无需手写 HTML 样式宿主或调用样式挂载。Root 不包含业务页面，内容由调用方提供。

## 真实根与实例上下文

Kit 创建 UIKitRoot 的组件身份，模板以 Piv 建立唯一真实根，公共节点输入与子内容交给该节点。

Kit 在读取子内容前登记 UIKitRoot 作为唯一应用根，提供一个 `{ isRoot: true }` 作为手工 payload 查询根。根存活期间再次创建 UIKitRoot 时立即报错，卸载后可重新挂载。

## 样式接入与文档生命周期

UIKitRoot 静态导入 `uikit-root.css → reset.css`，组件模块的静态样式先登记到 Style System。核心在读取子内容前调用 `cssRoot.mount({ createHost: true })`，同步提交当前规则。

CSSRoot 持有文档级共享样式投影：没有宿主时先编译成功，再在 head 创建 `style#css-root`；已有有效宿主时复用并保留前缀。重新挂载时复用同一宿主；Root 卸载不删除文档级节点或样式。编译失败不创建空宿主、不覆盖既有成功结果；同名非 style 节点或没有可用样式表的既有宿主明确报错。

## 鼠标选字

UIKitRoot 默认限制从其内部开始的鼠标左键选字。普通拖动保留控件自己的操作，普通文本和支持文本选区的输入框可直接用右键拖选；也可先按住 Alt 或鼠标右键，再用左键按浏览器原生方式拖选。

指针在根内时，单独点按 Alt 后 1 秒内开始的下一次左拖可选字；开始后即使超过 1 秒，也可继续选到松手。左拖中途点按 Alt 则立即从左键起点建立选区，并继续跟随拖动。已进入浏览器原生拖放的链接，以及不提供文本选区接口的原生数字框，不支持中途切换。

松开后选区仍可复制。单独右键点击保留浏览器菜单，根内用于拖选的右键手势不弹出菜单。文本输入框和原生数字框仍可点击定位光标、键入和用键盘选字。根外的内容保留浏览器原生行为。

实际根通过 `TextSelectionCapability` 共享同一组文档监听。根卸载时取消其登记，最后一个根退出时撤除监听。

## 默认外观

根自身具有最小视口高度、默认字体、中西文排版、正文颜色、背景和色彩方案。行高继承宿主，宿主继承链未指定行高时采用 CSS 初始值 normal。规则只消费根自身的样式，不通过后代标签重写子组件，不统一添加裸控件皮肤、滚动条或过渡。内容组件继续拥有自己的必要外观和状态。

颜色来源仍是 Style System 的独立材料，明暗模式由文档根 `data-theme` 决定，UIKitRoot 不提供另一套局部主题引擎。
