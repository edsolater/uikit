# UIKit 使用文档

从 [首次接入](../README.md#首次接入) 启动浏览器页面，再按正在完成的任务查阅入口。安装包根目录的 `README.md` 和这里的 `docs/README.md` 使用同一组路径。

## 选组件、传值与接交互

| 任务 | 入口 | 可以查到什么 |
| --- | --- | --- |
| 组合页面和业务内容 | [组件目录与示例](reference/Components.md) | 布局、内容、表单、导航、反馈及数据展示各用哪些组件 |
| 绑定真实节点 | [Piv 与通用 Props](reference/Piv.md) | `as`、`if`、`label`、`class`、`htmlProps`、`on`、`domRef` 和补充声明 |
| 向组件提供持续变化的值 | [JSX 中使用 State 与 Source](guide/JSX与State的简洁写法.md) | 何时直接传来源、何时读取值、怎样计算或保留一次快照 |
| 读取浏览器状态或组织值状态 | [状态与浏览器辅助能力](reference/Components.md#状态与浏览器辅助能力) | 标题、可见性、焦点、计数、布尔开关、集合和引用入口 |
| 查找可复用的 Plugin | [Plugin 能力索引](reference/PluginIndex.md) | 按用途查入口、适用对象、配置和控制能力 |
| 给已有节点加交互 | [Plugin 使用参考](reference/Plugin.md) · [命名习惯](guide/Plugin命名习惯.md) | 配置插件、取得 Controller 和通过 `use` 接入宿主 |
| 让已有内容可拖动、拆分和合并 | [Flow 使用说明](../src/components/plugins/kits/flow/README.md) · [设计意图](../src/components/plugins/kits/flow/README.md#设计意图) | 如何接入和替换控件，调整布局时应保留哪些体验，如何检查拖放结果 |
| 改变已挂载组件的输入或发起操作 | [Props 与 Controller](guide/组件Props与Controller状态.md#正常使用与特殊干预) | 如何通过 `ref`、函数式子内容或 `useController` 取得实例并使用字段和业务方法 |

## 样式与扩展

| 任务 | 入口 | 可以查到什么 |
| --- | --- | --- |
| 设计 Plugin 的样式与身份 | [Style System 中的 Plugin 设计](style/Plugin设计.md) | 定位能力、角色名称、DOM 身份和选择器 |
| 设计组件默认间距 | [组件的 Margin 与 Gap](style/组件的Margin与Gap.md) | 组件的默认 margin-block、Content 收边和 Flex、Grid 的间距归属 |
| 让组件作者直接表达视觉意图 | [Mixin 设计](style/Mixin设计.md) | [能力索引](style/Mixin设计.md#mixin-能力索引)、基础维度、具体效果与组合方式 |
| 使用组件样式、切换应用主题 | [应用样式与主题](style/CSS使用.md) | 挂载规则、使用 `$` 样式配置、设置明暗主题 |
| 定义或复用样式值 | [Token 使用方法](style/Token使用方法.md) | 何时管理 CSS 值，怎样命名、组合状态和覆盖实例 |
| 定义项目自己的 UIKit 组件 | [Kit 使用参考](reference/Kit.md) | 字段声明、组件身份、核心渲染、Controller 和根样式 |
| 判断组件需要哪些类型 | [UI Kit 类型设计](guide/类型设计.md) | 区分错误检查与智能提示，权衡类型精度和维护成本 |
| 设计或使用组件的默认与语义输入 | [Kit 公约](guide/Kit公约.md) | 信息组织与样式决策的分工，默认用法与外观逃生入口 |
| 定义一个宿主能力或协调多个宿主 | [Plugin 使用参考](reference/Plugin.md#定义与构建) | 单插件与多角色组合、节点就绪和资源清理 |
| 在页面上查看组件身份和范围 | [组件结构查看](guide/组件结构查看.md#使用入口) | 启用结构查看入口，识别实例标签与定义职责 |

## 包的公开入口

| 导入路径 | 提供的能力 |
| --- | --- |
| `@edsolater/uikit` | 组件与 Piv、Kit/Plugin、State/Source、浏览器渲染及 hooks |
| `@edsolater/uikit/style-system` | `cssRoot`、规则登记、Token、条件、Mixin 和主题材料 |
| `@edsolater/uikit/css/uikit-root.css` | 独立导入基础重置和样式层顺序时使用。包根已加载基础 CSS |
| `@edsolater/uikit/browser/document/visibility` | 非组件环境可单独取得 `documentVisibility` |

组件和 hook 从公开入口导入。文档中的实现文件可以辅助查证契约，业务代码通过表中入口消费。

## 给使用方项目的 Agent 添加入口

在使用方项目自己的 `AGENTS.md` 中声明何时读 UIKit 文档。下面适用于依赖位于 `node_modules` 的项目，其他安装布局使用该项目实际解析到的 UIKit 包目录。

```markdown
修改涉及 UIKit 的界面前，先读安装包内的
[UIKit 使用文档](node_modules/@edsolater/uikit/docs/README.md)。
按当前任务选择组件、Piv Props、State/Source、样式或扩展的参考页。
代码以该安装版本的公开出口和类型声明为准。
```

由使用方项目入口显式引导阅读。安装依赖只是提供文档路径，仍需核对 Agent 已读取所需页面。
