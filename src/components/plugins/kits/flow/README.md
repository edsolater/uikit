# Flow 可拖动布局

假设页面里有一份统计说明和一份记录。读者想把记录拖到说明右边，对照着填写，再把它拖回来。Flow 负责移动原有内容、拆分空间和调整大小。记录里的编辑框由你的页面创建，移动后仍是同一个编辑框。

## 设计意图

改变排版时，用户应该能接着刚才的工作。拆开两份内容再合回来，已经输入的文字、滚动位置和原来的控件都应保留。早期试用 Dockview 时，内置主题会改变整个工作区的外观。Flow 因此把布局交互和内容呈现分开，方便已有页面按自己的风格接入。

- **谁负责排版**　容器接入 `flowArea` 后划定可互相接收的范围。原有内容宿主接入 `flow` 后就是一个可移动单元。Flow 管成员顺序、拆分、合并和各区尺寸。
- **谁负责显示**　外层模板决定哪里可以抓取、显示哪些内容、如何选中。它可以把手柄交给标签，也可以用普通标题让多份正文同时可见。Flow、Tab 和 Panel 彼此无需了解。
- **怎样让操作容易发现**　静止时让正文占主位。鼠标扫过手柄或分隔线时，光标提示能做什么。拖动时预览放下的结果，结束或取消后撤掉提示。默认分隔线只画 1px，鼠标至少有 8px 可以按下。外层可关闭反馈或[替换分隔线](#选择分隔线)，视觉粗细和操作范围分别控制。

## 第一次使用

先按 [UIKit 首次接入](../../../../../README.md#首次接入) 启动页面。在已使用 `UIKitRoot` 的项目里，把下面的组件放进页面，渲染 `<Results />`。这段示例让两份内容同时可见。

```tsx
import { Container, Content, For, Piv, flow, flowArea, usePlugin } from '@edsolater/uikit'

export function Results() {
  const { plugin: letFlowArea, controller: { groups } } = usePlugin(flowArea)
  const { plugin: letSummaryFlow } = usePlugin(flow, { id: 'summary' })
  const { plugin: letNotesFlow } = usePlugin(flow, { id: 'notes' })

  return (
    <Container use={letFlowArea} style={{ height: '360px' }}>
      <For each={groups}>{group => group.mount(
        <Piv>
          <For each={group.members}>{({ id, handle: letDrag, slot: letSlot }) =>
            <Piv>
              <Piv use={letDrag}>{id === 'notes' ? '记录' : '统计说明'}</Piv>
              <Piv use={letSlot} style={{ height: '100px' }} />
            </Piv>
          }</For>
        </Piv>,
      )}</For>
      <Content use={letSummaryFlow}>完整率按完整问卷数除以收到的问卷总数计算。</Content>
      <Content use={letNotesFlow}>收到 120 份，完整 96 份。</Content>
    </Container>
  )
}
```

1. 按住“记录”标题，拖到“统计说明”正文的右边缘，看到虚线框后松开。两份内容会左右并排。
2. 拖动中间的分隔线，改变两侧宽度。要上下拆分，把标题拖到另一份正文的上边缘或下边缘。
3. 把“记录”标题拖回“统计说明”正文中央，两份内容重新进入同一组。拖到另一个标题的左半边或右半边，可以调整先后顺序。

## 这些绑定如何配合

| 示例中的名字 | 交给谁 | 作用 |
| --- | --- | --- |
| `letFlowArea` | 最外层容器的 `use` | 确定可移动的范围。不同区域之间不能互拖。 |
| `letSummaryFlow`、`letNotesFlow` | 原有内容组件的 `use` | 用稳定的 `id` 在最近的区域登记。每个区域内的标识必须唯一，标题可以重名。 |
| `groups` | 外层的 `For` | 每组占据一块空间。拆分时增加一组，移空时撤掉该组。 |
| `group.mount(view)` | 每组创建一次 | 把外层提供的界面放到该组的位置。 |
| `group.members` | 组内的 `For` | 按当前顺序提供各项的标识、拖动手柄和内容插槽。 |
| `letDrag` | 用户按住拖动的节点 | 限定拖动起点，让正文里的输入和选字可以独立操作。 |
| `letSlot` | 留给原内容的空节点 | 接收已登记的组件。不要在这里重新创建正文。 |

`usePlugin` 在模板里调用一次就能取得插件和控制器。变量名中的 `let` 标明插件已经配置好，传给组件的 `use` 即可。控制器的 `groups` 和 `dividers` 是随布局变化的列表，后者可用来读取现有分隔线及其方向。

## 选择分隔线

默认分隔线只画 1px。Flow 为竖线保留至少 8px 宽、为横线保留至少 8px 高的鼠标拖动区域。在线条两侧按住也能调整大小。静止时线条沿用文字颜色的 12% 不透明度，悬停时加深到 65%，光标提示可以拖动的方向。设置 `feedback: false` 会隐藏内置线条和落点提示，保留拖动能力。

要自行绘制分隔线，在创建区域时提供 `renderDivider`。下面的写法可以替换上例中创建区域的部分，沿用已导入的 `Piv`。

```tsx
const { plugin: letFlowArea, controller: { groups } } = usePlugin(flowArea, {
  renderDivider: ({ orientation, plugin: letResize }) => (
    <Piv
      use={letResize}
      style={orientation === 'vertical'
        ? { width: '12px', cursor: 'col-resize' }
        : { height: '12px', cursor: 'row-resize' }}
    >
      ⋮
    </Piv>
  ),
})
```

左右分区产生竖线（`vertical`），上下分区产生横线（`horizontal`）。每次拆分只创建对应的一条分隔线。请返回单个根元素，把图标和装饰放在这个元素内。可以换成自己的组件，把 `letResize` 传给分隔组件，接入分隔语义和方向属性。组件决定线条、图标和颜色，默认细线会退出。Flow 负责整块区域的鼠标拖动。即使自定义线条只有 1px，仍然可以在 8px 范围内按下拖动。更宽的组件可以用整个宽度拖动。使用 `renderDivider: () => null` 可以连同拖动区域一起去掉。

## 换成标签页

如果每组只显示一个成员，查看[可编辑的标签示例](examples/basic.tsx)及其[布局样式](examples/basic.style.ts)。示例把成员的 `id` 对应到标签值，把 `handle` 交给每个标签的 `use`，把 `slot` 交给对应面板里的空节点。外层保存每组的选中值，并在当前项移出后选择该组最后一项。

示例给 [Tabs](../../../kits/Tabs/README.md) 开启 `keepMounted`。未选中的面板会隐藏并继续占用运行资源，切换回来仍能看到原编辑状态。移除内容组件时，它会退出布局。

## 常见问题

- **能看到内容却拖不动**　确认标题接入了该成员的 `handle`，正文有对应的 `slot`。先试着拖到另一项正文的边缘，只有一项的组无法向自己拆分。
- **上下拆分后空间不足**　给外层容器明确的高度。分区内是否滚动由外层组件决定。
- **从 Dockview 版迁移**　把 `flow({ title })` 改为 `flow({ id })`，再由模板根据标识提供标题和组内界面。旧 SPEC 记录了早期接法，当前接口以本文为准。

详细操作和验证步骤见[拖放与尺寸调整](docs/拖放与尺寸调整.md)。核对改动是否保留原有体验，请看[行为约定与测试](test/Behavior.md)。想了解登记、分区与卸载的实现，请看 [Flow 架构](Architecture.md)。
