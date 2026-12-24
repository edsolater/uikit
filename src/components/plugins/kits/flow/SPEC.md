# Flow 动态排版

给已有容器接入 `flowArea()`，给其中每个内容宿主接入 `flow({ title })`。标题是标签显示的文字，宿主由原组件提供。

```tsx
import { Container, Content, flow, flowArea } from '@edsolater/uikit'

function Results() {
  return (
    <Container use={flowArea()}>
      <Content use={flow({ title: '统计说明' })}>按完整问卷数计算完整率。</Content>
      <Content use={flow({ title: '记录' })}>共收到 120 份，完整 96 份。</Content>
    </Container>
  )
}
```

在 UIKitRoot 内使用即可获得排版样式。区域默认最小高度为 16rem，可以通过容器尺寸分配更大的空间。[可编辑示例](examples/basic.tsx)展示了如何在核对数据时保留观察记录。

## 操作

- 点击标签切换内容，拖动标签到另一标签的前后调整顺序。
- 拖到内容边缘，按预览在左、右、上或下拆出新组。拖到另一组中央合并为标签。
- 拖动两组之间的分隔线调整尺寸。最后一个标签移出时，空组自动消失。

## 内容与生命周期

排版只在所属区域内进行。切换和跨组移动使用同一个宿主及业务子树，保留输入值和滚动位置。标题在登记时确定，可以重名。

内容随业务挂载和卸载加入或退出区域。需要动态移除时可用 Foundation 的 `Show` 控制子树存续。Piv 的 `if` 保留节点绑定，适用于显隐。区域卸载时释放布局和监听，重新挂载时按当前内容建立新布局。

[内部架构](Architecture.md)说明注册、布局与销毁顺序。
