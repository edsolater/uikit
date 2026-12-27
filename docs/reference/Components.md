# 组件目录与示例

以下组件与辅助函数都从 `@edsolater/uikit` 导入。先按信息职责选择组件，再从该组件的 Props 类型确认必填字段、动态来源和可用配置。示例链接指向随包提供的实际使用场景，应用中通过包根导入示例用到的公开能力。

## 组件接口速查

每个组件的 README 依次列出 Command、Props 和 Token。Title 与 [Heading](../../src/components/kits/Heading/README.md) 共用接口。底层元素声明见 [Piv](../../src/components/Piv/README.md)。

| 用途 | 组件 |
| --- | --- |
| 页面与布局 | [UIKitRoot](../../src/components/kits/UIKitRoot/README.md) · [Page](../../src/components/kits/Page/README.md) · [Main](../../src/components/kits/Main/README.md) · [Article](../../src/components/kits/Article/README.md) · [Section](../../src/components/kits/Section/README.md) · [Panel](../../src/components/kits/Panel/README.md) · [Content](../../src/components/kits/Content/README.md) · [Group](../../src/components/kits/Group/README.md) · [Container](../../src/components/kits/Container/README.md) · [Flex](../../src/components/kits/Flex/README.md) · [Grid](../../src/components/kits/Grid/README.md) · [Board](../../src/components/kits/Board/README.md) · [Card](../../src/components/kits/Card/README.md) · [NavigationRegion](../../src/components/kits/NavigationRegion/README.md) · [Divider](../../src/components/kits/Divider/README.md) · [Loop](../../src/components/kits/Loop/README.md) |
| 文字与数值 | [Heading](../../src/components/kits/Heading/README.md) · [Description](../../src/components/kits/Description/README.md) · [Text](../../src/components/kits/Text/README.md) · [Icon](../../src/components/kits/Icon/README.md) · [Value](../../src/components/kits/Value/README.md) · [Numeric](../../src/components/kits/Numeric/README.md) · [Percent](../../src/components/kits/Percent/README.md) · [StatusLight](../../src/components/kits/StatusLight/README.md) · [Stat](../../src/components/kits/Stat/README.md) |
| 输入与操作 | [Button](../../src/components/kits/Button/README.md) · [Link](../../src/components/kits/Link/README.md) · [Field](../../src/components/kits/Field/README.md) · [Label](../../src/components/kits/Label/README.md) · [Help](../../src/components/kits/Help/README.md) · [Input](../../src/components/kits/Input/README.md) · [TextArea](../../src/components/kits/TextArea/README.md) · [NumberInput](../../src/components/kits/NumberInput/README.md) · [InputRange](../../src/components/kits/InputRange/README.md) · [Checkbox](../../src/components/kits/Checkbox/README.md) · [Select](../../src/components/kits/Select/README.md) · [SelectInput](../../src/components/kits/SelectInput/README.md) · [Menu](../../src/components/kits/Menu/README.md) · [Details](../../src/components/kits/Details/README.md) · [Tab](../../src/components/kits/Tab/README.md) · [Tabs](../../src/components/kits/Tabs/README.md) · [MessageBoard](../../src/components/kits/MessageBoard/README.md) |
| 数据与内容 | [Table](../../src/components/kits/Table/README.md) · [Database](../../src/components/kits/Database/README.md) · [Json](../../src/components/kits/Json/README.md) · [Markdown](../../src/components/kits/Markdown/README.md) · [GraphCanvas](../../src/components/kits/GraphCanvas/README.md) · [StableCell](../../src/components/kits/StableCell/README.md) |

## 页面和内容

| 要表达什么 | 组件及用法 | 示例或指南 |
| --- | --- | --- |
| 接入根上下文、基础样式与默认主题 | `UIKitRoot` 包裹业务内容 | [应用根示例](../../src/components/kits/UIKitRoot/examples/root-boundary.tsx)、[应用样式与主题](../style/CSS使用.md#通过-uikitroot-接入) |
| 带标题、副标题、动作和正文的页面 | `Page` 以 `Main` 为根，接收 `title`、`subtitle`、`actions` 及正文 | [页面组合](../../src/components/kits/Page/examples/page-composition.tsx) |
| 组织同一块里的标题、说明和其他内容 | `Content` 采用普通文档流，保留同级留白并只裁块方向首尾 | [Content 规格](../../src/components/kits/Content/README.md)、[内容边界](../../src/components/kits/Content/examples/content-boundary.tsx) |
| 表达可独立阅读的一篇文章 | `Article` 提供原生 `article` 语义，并沿用普通内容流的排版 | [语义组件](../guide/语义组件.md)、[独立文章示例](../../src/components/kits/Article/examples/article-reading.tsx) |
| 在页面或文章中展开一个主题 | `Section` 提供原生 `section` 语义，与 Heading 共同表达主题边界 | [Section 规格](../../src/components/kits/Section/README.md)、[研究结果示例](../../src/components/kits/Section/examples/research-result.tsx) |
| 为主体提供可独立查阅的辅助信息 | `Panel` 提供原生 `aside` 语义，摆放位置由外层布局决定 | [Panel 规格](../../src/components/kits/Panel/README.md)、[研究结果示例](../../src/components/kits/Section/examples/research-result.tsx) |
| 一维排列或二维网格 | `Flex` 用 `$row`／`$col` 选择方向，`Grid` 用 `$columns` 定义列结构。两者直接管理子项外边距和间隙。优先使用默认间距，Flex 的紧密内容可用 `$gap="compact"`，`auto` 恢复默认，具体 CSS 值仅作逃生舱。两者均提供间隙线配置 | [方向切换](../../src/components/kits/Flex/examples/direction-switching.tsx)、[等宽与自适应分栏](../../src/components/kits/Grid/examples/column-layout.tsx) |
| 为一个信息体提供视觉承载 | `Card` 承载一个信息体，`Board` 是承载底层 | [组件嵌套](../guide/组件嵌套.md)、[卡片外观与大小](../../src/components/kits/Card/examples/appearance-and-size.tsx) |
| 标题、说明与文字 | 一个内容块最多拥有一个 `Heading`，默认沿用最近的 `Content` 的层级。`Heading` 可传 `description` 取得所属 `Description`。`Title` 是 `Heading` 的正式别名，前者偏向传统文档流的内容标题，后者偏向界面标题。两者默认自动定级，只有用户明确指定固定层级时才传 `level`。`Text` 默认段落，`inline` 用于真实行内语义或正常行内格式，排版容器同行无需额外指定；`strong` 表达原生重要性。辅助提示使用 `tone="hint"` | [标题与说明](../../src/components/kits/Heading/examples/heading-levels.tsx)、[文字来源](../../src/components/kits/Text/examples/text-sources.tsx) |
| 同一正文中的显式断点 | `Divider` 标记确需表达的内容断点 | [场景转场](../../src/components/kits/Divider/examples/scene-transition.tsx) |
| 按需展开阅读 | `Details` 提供原生展开语义 | [展开正文](../../src/components/kits/Details/examples/disclosure.tsx) |
| JSON 内容 | `Json` 展示可序列化的值，保留缩进并允许长字段折行 | [Json 用法](../../src/components/kits/Json/README.md) |
| Markdown 内容 | `Markdown` 渲染受支持的语法，可通过 `renderers` 变更指定节点的呈现 | [基础与自定义渲染](../../src/components/kits/Markdown/examples/basic-usage.tsx) |

## 表单、动作与反馈

| 要表达什么 | 组件及用法 | 示例 |
| --- | --- | --- |
| 执行动作或跳转 | `Button` 用 `onClick` 交付操作，`Link` 用 `href` 表达导航位置 | [按钮样式与状态](../../src/components/kits/Button/examples/appearance-and-state.tsx)、[导航目标](../../src/components/kits/Link/examples/navigation-targets.tsx) |
| 从一组命令中执行操作 | `Menu` 用 `label` 命名入口，用 `items` 声明动作和子菜单。可加 `group` 分组、`icon` 对齐图标、`shortcut` 提示叶项快捷键。多个分散入口共用正文时可[直接使用 menu 插件](Plugin.md#多入口菜单) | [菜单用法](../../src/components/kits/Menu/README.md)、[默认与定制菜单](../../src/components/kits/Menu/examples/actions.tsx) |
| 切换页内内容 | `Tabs` 根据当前值组织多个 `Tab` 与对应面板 | [标签切换](../../src/components/kits/Tabs/examples/panel-switching.tsx) |
| 为文字或操作添加辅助图形 | `Icon` 用 `shape` 接收图形，用 `filled` 选用填充路径 | [图标规格](../../src/components/kits/Icon/README.md)、[图标用法](../../src/components/kits/Icon/examples/icon-variants.tsx) |
| 关联标题、提示和一个控件 | `Field` 提供共同身份和紧密排列，适配控件默认关联。需要显式接线时可在函数式子内容中解构 Controller 的 `id` | [字段关联](../../src/components/kits/Field/examples/field-association.tsx) |
| 文本或数值编辑 | `Input` 用于单行输入，`TextArea` 用于多行，`NumberInput` 用于数值，`InputRange` 用于连续范围 | [单行输入](../../src/components/kits/Input/examples/basic-usage.tsx)、[数值编辑](../../src/components/kits/NumberInput/examples/editing-and-scrubbing.tsx) |
| 选项与确认 | 用 `Select` 选择有限选项，`SelectInput` 搜索并选择，`Checkbox` 表达二态确认 | [选择选项](../../src/components/kits/Select/examples/option-selection.tsx)、[关联标题的勾选](../../src/components/kits/Checkbox/examples/labeled-selection.tsx) |
| 局部导航或状态反馈 | `NavigationRegion` 表达具名导航区域，`MessageBoard` 按 `tone` 呈现消息 | [章节导航](../../src/components/kits/NavigationRegion/examples/section-navigation.tsx)、[消息状态](../../src/components/kits/MessageBoard/examples/feedback-states.tsx) |

字段标题为控件建立原生关联，按钮负责单独的操作。输入框以 `htmlProps` 提供原生字段。

```tsx
import { Button, Field, Flex, Input } from '@edsolater/uikit'

export function ProjectFields(props: { onSave: () => void }) {
  return (
    <Flex $col>
      <Field label="项目名称">
        <Input htmlProps={{ name: 'name', placeholder: '例如：季度规划' }} />
      </Field>
      <Button onClick={props.onSave}>保存项目</Button>
    </Flex>
  )
}
```

## 集合与数据展示

| 要表达什么 | 组件及用法 | 示例或规格 |
| --- | --- | --- |
| 对一组数据重复渲染 | `Loop` 通过 `each` 提供集合，内容函数取得当前条目 | [响应式列表](../../src/components/kits/Loop/examples/reactive-list.tsx) |
| 表格及数据库式列展示 | `Table` 按二维坐标渲染，`Database` 组织记录、列、标题及 Json 和 Table 视图 | [记录表格](../../src/components/kits/Table/examples/record-table.tsx)、[数据列展示](../../src/components/kits/Database/examples/market-events.tsx) |
| 保持尺寸稳定的动态单元格 | `StableCell` 按内容身份稳定尺寸，可配合 `createStableCellMemory` | [动态单元格](../../src/components/kits/StableCell/examples/stable-cell.tsx) |
| 读数与指标 | `Numeric` 和 `Percent` 呈现数字与百分比，`Stat` 组织指标 | [指标规格](../../src/components/kits/Stat/README.md) |

## 状态与浏览器辅助能力

| 要做什么 | 包根入口 |
| --- | --- |
| 持有值、传递来源或取一次结果 | `createState`、`state`、`source`、`val`、`slice`。见 [State 与 Source 指南](../guide/JSX与State的简洁写法.md) |
| 按来源显示或遍历子内容 | `Show`、`For`。它们在渲染位置消费传入的 Source |
| 同步或读取浏览器状态 | `useDocumentTitle` 同步标题，`useDocumentVisibility` 读取页面可见性，`useDocumentFocus` 读取文档焦点 |
| 组织值状态 | `createCounter`、`createToggle`、`createIdent`、`createMatcher` 分别组织计数、开关、标识和匹配。`createCollection` 是预留入口，调用会抛错 |
| 取得引用 | `createDomRef` 接收真实元素，`createRef` 接收组件控制对象。见 [Piv 的引用协议](Piv.md#html-属性事件和引用) |
| 管理浏览器任务或调试结构 | `useBrowserAnimationFrame` 提供帧调度，`ComponentIdentityMarkerStructureViewTrigger` 开启 [结构查看](../guide/组件结构查看.md#使用入口) |

底层节点绑定见 [Piv](Piv.md)。需要给现有节点加焦点、拖放和浮层时，到 [Plugin](Plugin.md#内置能力) 选择能力。更多公开组件和能力可从 [组件出口](../../src/components/index.ts)、[Foundation 出口](../../src/foundation/index.ts) 和 [浏览器与值状态出口](../../src/capabilities/index.ts) 查证。
