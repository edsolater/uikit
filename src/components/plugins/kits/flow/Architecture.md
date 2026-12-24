# Flow 排版插件

[项目架构](../../../../../Architecture.md) · [接入与行为](SPEC.md)

## 入口与职责

`src/index.ts` 经 `src/components/index.ts` 导出 `flowArea`、`flow` 和 `FlowOptions`。本目录负责将现有宿主组织为一个可拖动的排版区域。

| 文件 | 职责 |
| --- | --- |
| [flowArea.ts](flowArea.ts) | 通过容器的 DOM 引用创建布局，用弱映射关联区域节点和布局实例。 |
| [flow.ts](flow.ts) | 挂载后取得最近的区域，以给定标题登记原宿主。 |
| [dockview.ts](dockview.ts) | 创建和销毁 Dockview，分配面板身份，接入原节点，限制标签关闭行为。 |
| [flow.style.ts](flow.style.ts) | 导入原生控件样式，将 UIKit 主题材料和区域尺寸规则限定在排版区域。 |
| [examples/](examples/) | 用 [basic.tsx](examples/basic.tsx) 展示统计说明和可编辑记录。 |
| [flow.browser.test.tsx](flow.browser.test.tsx) | 验证公开入口、示例、浏览器拖动、节点连续性和卸载。 |

## 运行链

```text
容器 use={flowArea()} → Piv 绑定 domRef → createLayout → Dockview 实例
内容 use={flow({ title })} → Foundation onMount → findLayout → add
  → Dockview 创建标签与内容容器 → 原位置留锚点，原宿主移入内容容器
拖动或切换标签 → Dockview 改变分组和可见性 → 原宿主继续工作
```

`createInactivePlugin` 在配置时收集声明，Piv 通过真实节点接入。内容插入父容器后再查找带 `flow-area` 身份的最近祖先。区域映射仅用于定位布局实例，布局、活动标签和分组顺序由 Dockview 维护。

适配层将宿主通过面板参数交给内容渲染器。常驻渲染使隐藏的内容保持挂载，Solid 管理原业务子树。标签只有标题，删除键在标签上停止传递。用户在编辑控件中仍可删除文字。

内容卸载触发挂载清理，移除对应面板。渲染器释放时将宿主移回锚点，交由原渲染链处理。区域卸载先撤销映射，再释放标签监听与 Dockview 实例，最后删除布局根。先销毁区域时，子项清理只处理仍在实例中的面板。

## 依赖边界

`dockview.ts` 接入原生布局入口，`flow.style.ts` 接入配套样式。构建将 `dockview` 及其子路径作为外部运行依赖，保持 UIKit 原有产物路径。业务通过插件配置标题和宿主。区域内部的适配器、实例和面板身份均为私有实现。
