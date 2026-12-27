# Style System 中的 Plugin 设计

Plugin 给已有节点增加一项能力。设计时先想清楚使用者要完成什么，再决定哪些样式、状态和行为应该一起交付。能力的正式名称由作者在定义处直接写明，Style System 和 DOM 使用同一个名字。

## 让一次声明表达完整的定位意图

关闭按钮需要放在面板右上角。面板提供定位参照，按钮负责内容和交互，定位插件负责怎样放置按钮。

```tsx
<Button use={absolute({ top: 8, right: 8, zIndex: 2 })}>关闭</Button>
```

换成工具栏，也可以将同一类定位需求交给插件。

```tsx
<Flex use={fixed({ insetInline: 0, bottom: 0, zIndex: 10 })}>
  {actions}
</Flex>
```

[定位插件](../../src/components/plugins/kits/position/position.ts) 设置定位方式、偏移和层叠顺序。数字偏移表示像素，字符串保留 CSS 单位或表达式。偏移可以接受 Source。插件不增加包裹节点，按钮的文字、工具栏的排列方式和各自的视觉外观继续由宿主负责。

## 名称直接写在定义处

以拖动手势为例，TypeScript 入口叫 `dragGesture`，定义中的 `name` 写成 `'drag-gesture'`。这两个名字分别供代码调用和 DOM 识别。重命名变量不会改变 CSS 匹配结果。

**空格用来分隔不同的 Plugin 身份。** 例如，`data-plugin="clickable drag-gesture"` 表示两项能力。写成 `drag gesture` 就会被识别为两个名称，因此每个 `name` 必须非空且不含空白字符。

框架原样登记 `name`，不添加组件前缀。`drag-gesture`、`dragGesture` 和 `DragGesture` 都可以用作名称，选择器须与声明的拼写和大小写一致。审查时只需核对身份能否准确匹配，无需为统一命名风格而改名。

组合插件的每个角色都遵循同一个约定。以下摘自 [Popover 的角色定义](../../src/components/plugins/kits/Popover/popover.ts)，省略了组合 Controller 的快捷方法。

```ts
const popover = createInactivePlugins({
  trigger: { name: 'popover-trigger', pluginCore: popoverTriggerCore },
  body: { name: 'popover-body', pluginCore: popoverBodyCore },
})
```

`trigger` 决定通过 `plugins.trigger` 和 `controller.trigger` 访问哪个角色。`popover-trigger` 决定选择器怎样找到触发节点。即使访问字段改名，节点仍保留原有的能力身份。

## 根据样式的用途选择标记

通过 `use` 接入的能力会自动登记到同一宿主的 `data-plugin`。组合使用时名称以空格分隔，同一名称只出现一次。样式使用 `~=` 匹配其中一个完整名称，避免依赖排列顺序。

| 要识别的对象 | 选择器 |
| --- | --- |
| 装有点击能力的宿主 | `[data-plugin~="clickable"]` |
| 具有点击能力的 Button | `.Button[data-plugin~="clickable"]` |
| 当前打开的 Popover 正文 | `[data-plugin~="popover-body"]:popover-open` |

能力身份说明宿主接入了什么。暂时禁用交互时，插件仍可能挂载。浏览器决定浮层是否打开、焦点是否可见。插件已知的配置和交互结果由实际宿主提供给 Token。

例如 [droppable](../../src/components/plugins/kits/dragAndDrop/droppable/droppable.ts) 在接收区的 `style` 中直接提供 `drop-hovering` 和 `drop-acceptable`。材料移入但不符合要求时，前者为 1，后者为 0。离开后两者归零。示例用这些值区分拒绝和允许接收，保留原有 DOM 标记。

Popover 正文从配置提供 `popover-gap` 和 `popover-placement`，分别选择距离和避让方向。显隐依赖原生 `:popover-open`，关闭时才需要的声明由[规则地址](../../src/components/plugins/kits/Popover/popover.style.ts)限定。

## 父布局如何识别自行定位的子项

父布局如果清除所有直接子元素的外边距，就会覆盖对话框居中所用的 `margin: auto`。普通 DOM 父子关系在弹窗进入浏览器顶层后仍然成立。

Container 通过 [inFlowItem](../../src/style-system/pieces/conditions/layout.ts) 识别接受间距管理的子项。真实元素需要绝对定位或固定定位时，统一通过 `absolute()`、`fixed()` 同时声明定位行为与身份。原生对话框、Popover 和全屏元素沿用原生标记。具体边界见[样式文件写法](样式文件写法.md#让父布局识别自行定位的元素)。

Plugin 的配置、生命周期与多角色协作见 [Plugin 使用参考](../reference/Plugin.md)。
