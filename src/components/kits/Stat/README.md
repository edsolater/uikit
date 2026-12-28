# Stat · 承载动态信息

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts)

## Command

组件没有专用命令。通用入口 `Stat.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `children` | `JSX.Element` | 需要稳定显示的动态内容 |
| `fitContent` | `boolean` | 按当前内容收放，空内容可收至零高。 |
| `heightKey` | `string` | 位置稳定的持久化键，用于复用相近宽度下的历史高度。 |
| `ready` | `boolean` | 内容已就绪并可记录自然高度。缺省时以非零自然高度判断。 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

[样式内部使用](./styles.ts)的 Token 有 `contentHeight`、`fitContent`。

Stat 承载会异步到达或动态变化的界面信息。它为这些信息保留阅读位置，避免加载、刷新或内容缩短时把相邻区域推来拉去。

## 保持当前页面的空间

- 默认在内容为空时至少预留一行。内容曾经展开后，当前实例保留已呈现的高度，后续的空内容或较短内容可以继续占用原位置。
- 想让周围布局跟着当前内容收放时，使用 `fitContent`。这个模式下，空内容可以收至零高，并暂停使用和更新历史占位。

## 刷新后记住同一位置的高度

- 提供 `heightKey` 后，Stat 可以在再次打开时复用同一界面位置在相近可用宽度下的已知高度。键随界面位置保持稳定，切换显示对象时仍可复用。
- 真实内容的自然高度用于更新下次的占位。即使本次仍保留较高的空间，下次也可以使用更短的高度。不同可用宽度下的记录分别服务各自的布局。
- `ready` 告诉 Stat 当前是不是已经呈现真实内容。显式传 `false` 时，骨架或加载提示可以占位，但不会被记作真实高度。省略 `ready` 时，具有非零自然高度的内容可用于更新记录。
- 页面可以在历史高度尚未就绪时先显示。历史记录不存在或读取失败时，使用本次页面的默认占位与真实内容。真实内容先到达并确定高度后，较晚读到的历史值不会再把该位置撑开。

```tsx
<Stat heightKey="report.overview.summary" ready={summaryReady}>
  {summaryContent}
</Stat>
```

Stat 决定记住什么高度以及何时使用它。持久存储由 [IndexedDB](../../../capabilities/browser/indexedDB/SPEC.md) 提供。
