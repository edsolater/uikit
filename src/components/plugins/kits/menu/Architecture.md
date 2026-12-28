# Menu 的角色与运行关系

[包入口](../../../../index.ts)经[组件出口](../../../index.ts)公开 `menu`、`MenuOptions` 和 `MenuController`。调用方式见 [Plugin 使用参考](../../../../../docs/reference/Plugin.md)。这里说明菜单各层怎样协作。

```text
menu/      让现有按钮和内容节点组成命令菜单，向调用方交付选中的标识。
  examples/  用旅行清单演示多个入口、子菜单和退出后的焦点去向。
```

[menu.ts](menu.ts) 组合触发端、正文与菜单项。[menu.style.ts](menu.style.ts) 负责正文滚动范围和活动、禁用反馈。[浏览器测试](menu.browser.test.tsx) 从包入口验证节点关系、焦点和命令。[清单示例](examples/shared-actions.tsx) 提供内容与回调。

## 独立组装

[Menu 组件](../../../kits/Menu/Architecture.md) 是一种典型用法。独立使用时，把 `plugins.body` 交给自选的正文宿主即可，它已组合 `popover` 的正文能力。用布局组件组织分组、图标和提示，把 `controller.item(id)` 或子层的 `trigger` 交给整行。行内留白、活动底色和禁用反馈作用在同一宿主上，组间间隙留在行外。插件只接收有序标识，无需理解组名或快捷键提示。

## 每层怎样找到成员

`configPlugin(menu, options)` 建立根层。`configPlugin(controller.submenu, options)` 用相同机制建立子层。每层配置一次 [Popover](../Popover/popover.ts)，多个根按钮共用同一个 `trigger`。子层的 `trigger` 同时包含父层的菜单项插件，父项只接入一次。

1. 叶项通过 `controller.item(id)` 接入。各项在 `domRef` 交付时按业务标识登记节点与可选的子层控制器。各层共用 FNKit 的 `IdGenerator` 分配带 `uikit-menu-` 前缀的 DOM ID，业务标识可以跨层重复。
2. 本层按 `items` 的顺序留下已登记的成员，交给 [Navigation](../navigation/navigation.ts) 的控制器循环导航。每层只维护自己的位置，关闭导航栈。当前项移除后把回退到的首项设为新目标，旧项重新加入时保留这个位置。
3. 正文持有焦点。`aria-activedescendant`、各项的 `data-active` 和 `menu-current` 都取自本层当前位置。打开、移动或重排后，菜单将活动项滚入视野。禁用项可定位，`aria-disabled`、`menu-disabled` 和激活判断共用 `isDisabled`。各项在自己的宿主提供 1 或 0。

## 从页尾进入分享

1. 点击页尾按钮，[Button](../../../kits/Button/Component.tsx) 沿用原生激活。Popover 按实际按钮定位，聚焦通过 `createDomRef` 指定的正文。按 ↑ 打开时停在末项，其余入口从首项开始。
2. 按 ↓ 时，正文上的 [Keyboard](../keyboard/keyboard.ts) 让 Navigation 移到“分享”。指针从节点反查本层标识，点击时仅当 Navigation 确认它是当前项才激活。分隔内容、其他层的项和已从列表移除但仍挂载的节点都不能激活动作。
3. 按 →、Enter、空格或点击可用分支，菜单把父项作为子层锚点，把父正文交给 Popover 作为返回目标。请求只对已挂载的正文生效，防止离开分支后才弹出菜单。子正文用父项的 ID 标明名称。父层仍停在“分享”。
4. 子层按 ← 或 Esc 只关闭子层，焦点回到父正文。父层再按 Esc 回到页尾按钮。选择叶项时，只有本层调用 `onSelect(id)`，随后直接请求关闭根浮层，原生浮层关系一并收起子层。
5. Tab 和 Shift+Tab 保留浏览器的默认导航，外部点击由原生浮层处理。是否补回焦点由 Popover 的[焦点恢复模块](../Popover/focusRestoration.ts)判断。Menu 只指定目标和关闭哪一层。

## 撤回与释放

菜单项的 `domRef` 撤回时清除旧节点的反向关联。只有该节点仍是本层标识对应的宿主，才移除成员并重新计算可导航顺序。这样同一操作从分支改成叶项时，旧行退出不会抹掉新行的登记。

离开或移除当前分支时收起旧子树。空层撤回活动引用并关闭，再次触发时若仍为空则取消打开。正文与按钮随宿主退出，节点声明撤回事件和引用，Popover 解除触发关联并处理仍在撤回正文内的焦点，所属作用域释放各层的响应式副作用。
