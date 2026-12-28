# Card · 组织独立信息

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

组件没有专用命令。通用入口 `Card.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `soft` | `boolean` | 固定选项 |
| `solid` | `boolean` | 固定选项 |
| `variant` | `"soft" \| "solid"` | 承载方式 |
| `small` | `boolean` | 固定选项 |
| `large` | `boolean` | 固定选项 |
| `xlarge` | `boolean` | 固定选项 |
| `size` | `"small" \| "large" \| "xlarge"` | 尺寸分组 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。承载样式见 [Board](../Board/README.md#token)。

## 文档定位

- 本文档是调用方判断是否使用 `Card`、怎样选择属性以及怎样进行特殊样式覆盖的完整入口。
- Surface 为什么不是组件，见 [失败组件](../../../../docs/组件失败记录.md)。

## 组件定义

`Card` 给一个可独立辨认的对象提供视觉边界，例如项目、账户摘要或资料条目。用户可以把卡内的名称、说明、状态与操作作为同一个对象来理解。

```txt
Card = 一个独立信息单元 + variant + size
```

最小调用已经是完整可用的 Card：

```tsx
<Card>
  <h2>账户摘要</h2>
  <p>这里是同一个账户单元中的信息。</p>
</Card>
```

Card 默认提供内边距、圆角、背景、边框和阴影，采用块排版，保留内容首尾的外边距。需要固定间隔、顺序排列或分栏时，在卡片内组合 Flex 或 Grid。

## 什么时候使用

- 用户需要分别辨认、浏览或操作同类对象时，可以为列表或网格中的每个对象使用一个 `Card`。
- 能独立阅读的账户摘要也可以使用 `Card`。是否可操作取决于对象的用途。

## 什么时候不使用

- 只需要无视觉身份的 DOM 分组时，使用 `Piv` 或原生元素。
- 只需把共同描述同一主体的内容排在一起时，使用 [Group](../Group/README.md)。需要让主体本身以独立对象出现时，再选择 `Card`。
- 页头的连接状态或登录提示属于附近内容的补充说明，使用 `Text tone="hint"`，或由相应的 `Heading` 通过 `description` 承载。
- 页面主区域、侧边栏、详情 Pane 或普通 Section 应按真实区域角色定义，不能因为它有背景就改叫 Card。
- Popover、Dialog 和 Menu 拥有自己的交互与层级协议，不使用 Card 代替。
- Card 不负责 Drag、Top Layer 提升、页面宽高、外部定位或周围布局。

## 快速使用

### 默认 Card

```tsx
<Card>普通信息单元</Card>
```

### 与正文语义组合

Card 为一篇独立正文提供视觉承载时，在内部组合无皮肤的 Article：

```tsx
<Card>
  <Article>可独立理解的正文</Article>
</Card>
```

外层 Card 保留容器根节点与材质，内层 Article 通过 Content 呈现原生 `article`；两者各自拥有实例。若 Card 是正文中的资料卡片，也可以放在 Article 内。嵌套顺序按实际含义决定，见 [组件嵌套](../../../../docs/guide/组件嵌套.md)。Card 不提供 `use` 内容模式；语义组件当前列表见 [语义组件](../../../../docs/guide/语义组件.md)。

### 选择视觉声量

```tsx
<Card soft>归档项目摘要</Card>
<Card>默认信息卡片</Card>
<Card solid>需要稳定阅读对比的信息</Card>
```

### 选择物理尺度

```tsx
<Card small>紧凑信息</Card>
<Card>默认信息</Card>
<Card large>宽松信息</Card>
<Card xlarge>大尺寸信息单元</Card>
```

## Props 总览

`CardProps` 组合了公共输入、材质和尺寸：

```ts
type CardProps = KitProps<{
  controller: CardController
  domTag: PivSupportedElementTag
}> &
  CardVariantProps &
  CardSizeProps
```

### Card 自有属性

| 属性                       | 类型                                                  | 默认值      | 含义                             |
| -------------------------- | ----------------------------------------------------- | ----------- | -------------------------------- |
| `soft`、`solid`            | `Source<boolean \| undefined>`                        | `undefined` | 确定的视觉声量描述词。           |
| `variant`                  | `Source<'soft' \| 'solid' \| undefined>`              | `undefined` | 视觉声量会变化时使用的不定字段。 |
| `small`、`large`、`xlarge` | `Source<boolean \| undefined>`                        | `undefined` | 确定的物理尺度描述词。           |
| `size`                     | `Source<'small' \| 'large' \| 'xlarge' \| undefined>` | `undefined` | 物理尺度会变化时使用的不定字段。 |

确定描述词和值字段都可以响应式变化。不定字段一旦声明便接管同组输入；同组冲突只警告，不中断运行。

### 从 Piv 继承的属性

| 属性          | Card 中的含义                                                     |
| ------------- | ----------------------------------------------------------------- |
| `as`          | 选择 Card 根原生元素，默认是 `div`；不替代独立 Article 语义组件。 |
| `children`    | 提供属于同一个信息单元的完整内容。                                |
| `id`          | 设置根元素原生 id。                                               |
| `if`          | 为 `false` 时 Card 与 children 都不进入 DOM。                     |
| `class`       | 与根身份 `Card` 合并，用于业务身份或特殊表现。                    |
| `style`       | 设置根元素行内样式或单实例 CSS 变量。                             |
| `htmlProps`   | 设置原生 HTML、ARIA、`data-*` 或 DOM property。                   |
| `on`          | 注册根元素原生事件；Card 本身不增加点击协议。                     |
| `domRef`      | 取得根 DOM，作为命令式逃生口。                                    |
| `use`          | 注入稳定性质或能力。                                              |
| `shadowProps` | 上层组件封装 Card 时转交低优先级 Piv props。                      |

`as` 由 `PivSupportedElementTag` 约束。`htmlProps`、`ref` 和 `domRef` 按 Card 支持的原生标签范围检查类型。

## Variant

`variant` 只调整同一种 Card 的视觉声量，不表示业务种类、交互状态或 Top Layer 层级。

| 写法           | 表现                                     | 适用场景                 |
| -------------- | ---------------------------------------- | ------------------------ |
| 省略 `variant` | 半透明主题背景、柔和边界、基础卡片阴影   | 普通信息卡片。           |
| `soft`         | 更透明的主题背景、更弱边界、更轻阴影     | 低强调的独立信息单元。   |
| `solid`        | 实体主题背景、完整柔和边界、基础卡片阴影 | 需要稳定文字对比的卡片。 |

- 默认 variant 通过省略表达，不提供 `normal`。
- `soft` 不是 disabled，也不降低内容可读性。
- `solid` 不表示 Card 被提升到 Top Layer。

## Size

`size` 只调整 Card 内部容纳内容的物理尺度，不设置外部宽高或定位。

| 写法        | Padding     | Radius       | 适用场景                   |
| ----------- | ----------- | ------------ | -------------------------- |
| `small`     | `--space-4` | `--radius-3` | 紧凑信息单元。             |
| 省略 `size` | `--space-6` | `--radius-4` | 普通信息单元。             |
| `large`     | `--space-7` | `--radius-4` | 宽松信息单元。             |
| `xlarge`    | `--space-8` | `--radius-4` | 内容较多的大尺寸信息单元。 |

尺寸确定时优先写 `small`、`large` 或 `xlarge`。具体档位由现有界面状态决定时，使用 `size`；它的字段轮廓明确告诉阅读者该分类是不定的。

variant 与 size 的默认解析结果都是 `undefined`，没有额外的默认候选。

## 与 Board 共用承载

Card 是一级独立信息体，Board 是零点五级承载角色。二者调用同一渲染实现，分别登记 Card 或 Board 身份，只创建一个原生节点，不互相套壳。Card 默认采用块排版，Board 保留网格和按尺寸变化的 gap。两者都不裁剪内容首尾的外边距。

材质唯一落在 `../Board/styles.ts`，Card 自身的块排版归 `styles.ts`；正文需要裁边时，在 Card 内组合 Content 或 Article。Card入口选择自己的身份样式类，共享节点本体只转交调用方的class，不识别Card语义或分支。背景、边界、阴影、内部空间按上述 variant 与 size 规则产生；不再维护旧 `--Card-*` CSS 变量。`boardBorder` 是可供信息主体派生的公开边界材料；MessageBoard 在同一承载根消费自己的反馈边界，不修改 Board 的后代或默认材质。业务调用方按公开组件协议组合，不传样式袋。

## 交互边界

- 整张卡片承担一个主操作时，使用 `as="button"`。整张卡片导航到已有地址时，使用 `use={link({ href })}` 在卡片外生成链接。这样键盘操作和辅助技术语义由原生元素提供。
- 一张卡片有多个独立操作时，保留普通容器，各个操作使用自己的按钮或链接。整卡按钮或链接内部只呈现内容，独立操作放在外面。
- Top Layer 的提升状态与提升阴影仍由 Top Layer 负责。

例如，项目卡片触发启动操作：

```tsx
<Card as="button" htmlProps={{ type: 'button' }} on={{ click: launchProject }}>
  <Text inline strong>
    项目控制台
  </Text>
  <Text inline>启动并打开</Text>
</Card>
```

## 主题与性能

- 所有 variant 都从当前主题的 `--color-surface`、`--color-line-soft` 和阴影 Token 取值；暗色主题不复用硬编码半透明白色。
- Card 禁止使用 `backdrop-filter: blur(...)` 和 `filter: blur(...)`。
- 当前颜色增强只有 `saturate(1.12) brightness(1.03)`，不移动像素，也不是 Card 成立的前提。
- 如果 Trace 显示颜色过滤仍有明显合成成本，可以直接删除过滤，只保留背景、边框和阴影。
