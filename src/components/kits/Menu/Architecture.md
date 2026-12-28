# Menu 的动作树与交互

从[包入口](../../../index.ts)经[组件出口](../../index.ts)取得 `Menu`、`MenuProps` 和 `MenuItem`。`Menu` 是公开组件与插件的典型组合。需要自己组织入口、正文或操作行时，可直接按[多入口示例](../../plugins/kits/menu/examples/shared-actions.tsx)组装。真正的开关、键盘、活动项和焦点行为由 [menu 插件](../../plugins/kits/menu/Architecture.md) 管理。Props 用法和行为约定见 [README](README.md)。

## 文件和目录

| 位置 | 负责什么 |
| --- | --- |
| [props.ts](props.ts) | 定义组名、图标、叶项快捷键提示，约束叶项与分支的互斥输入，定义三种定制函数能取得的内容。组件使用 Kit 实例控制，包根的 `MenuController` 仍属于插件 |
| [Component.tsx](Component.tsx) | `kit()` 定义组件。根层与子层共用 `renderLevel`，分别由 `renderButton` 和 `renderRow` 提供入口 |
| [styles.ts](styles.ts) | 为短命令和分支箭头保留卡片宽度，窄屏留出子层空间。滚动、活动项和禁用样式归插件 |
| [examples/](examples/actions.tsx) | 同一组清单动作分别交给默认与定制菜单，通过最近选择回显结果 |
| [Component.browser.test.tsx](Component.browser.test.tsx) | 从包入口验证默认与替换宿主的行为，以及菜单打开时更新数据的结果 |

## 从「更多操作」到「复制链接」

1. Menu 消费业务字段，将其余节点声明随 `triggerProps` 交给根按钮。根层通过 `configPlugin(menu, …)` 取得触发端、正文和控制器。按钮接收名称、空列表禁用状态与触发能力。自定义按钮沿用同一份声明。
2. `renderLevel` 只处理本层。它按 `id ?? label` 建立有序映射，渲染和插件导航共用标识顺序。相邻组名决定分隔位置，图标列按整层决定。分隔不占标识。叶项提示由 [formatShortcut](../../plugins/kits/keyboard/keyboard.ts) 生成，按键绑定留给业务宿主。卡片通过 `cardProps` 接入本层正文。定制函数取得同一批 `children`，附加的标题不登记为菜单项。
3. 「分享」通过父层控制器的 `submenu` 配置下一层。子层的触发声明已包含父项身份，「分享」这一行只接入一次。子卡片打开时由浮层定位到这一行。父层保留当前位置。
4. 「复制链接」通过子层的 `controller.item(id)` 登记。行内可替换内容，整行仍共用一份交互声明。按 Enter 或点击文字后，插件交付本层标识，组件查到最新叶项并执行其回调。插件收起菜单，Popover 根据实际焦点去向决定是否恢复。

## 列表更新与撤回

每层通过 Foundation 的 `mapArray` 按标识复用行。`Flex` 以间隙线划分相邻组，`Grid` 对齐图标与正文。叶项用 `Flex` 的 `$justify="space-between"` 让提示在空间不足时换行。子卡片在各组之外挂载，移动分支行时不移动已展开的浮层。名称、权限、子项和回调来自当前映射。重排改变顺序，标识不变的行仍可作为活动项。子菜单读取所属分支的数据，撤销分支权限时子层列表变空，由插件关闭该层。

移除一项时，条目作用域和宿主一同退出。插件撤回该项的节点登记，子层随分支释放。剩余项的位置回退、空层关闭和焦点交接沿用插件的规则。组件不保存第二份导航位置。
