# 维护契约

- Guide 契约见 [how-to-write-guide.md](../how-to-write-guide.md)。
- Button 的调用选择见 [Button 设计规格](../../src/components/kits/Button/Button.spec.md)。
- 修改 Button 的公开语义、输入轮廓或输出协议后，必须同步本文档。

# Button 基础组件

## 业务目标

`Button` 是当前界面里可独立识别的命令入口。它把动作内容、动作名、四个 Variant 分组和可合并 Status 翻译成一个原生 `button`，并内置 `clickable`。

```txt
调用方
  ├─ children / label：动作信息
  ├─ appearance / tone / emphasis / size：Variant 分类
  └─ loading / disabled：外部状态波
          ↓
        Button（内置 clickable）
          ↓
原生 button + data-* + ARIA / disabled
```

## 使用判断

- 保存、确认、取消、清除、删除、重试等当前位置命令使用 Button。
- 需要给已有内容本身接入点击时，保留按用途选定的组件，再为实际点击目标接入 [`clickable`](../../src/components/plugins/kits/clickable/clickable.spec.md)。
- 改变 URL 或页面位置时使用 Link。
- 输入值使用 Input；切换持续状态使用对应表单控件。
- `children` 承载可见动作内容；纯图形内容通过 `label` 提供动作名。

Launcher 的端口文字可以展开「自定义端口」，以 `Text` 保留其信息身份，同时提供点击和键盘操作。该触发目标用 `role="button"`、可访问名称和 `aria-expanded` 告知辅助技术它的操作与状态。表单里的「启动并打开」是独立命令，由 `Button` 呈现。

## 样式输入

样式参数优先直接写在按钮上，例如 `<Button $gap="1rem">保存</Button>`。`$styleConfig` 是整组来源或覆盖需要时的逃生舱，字段与直接属性同名，例如 `<Button $styleConfig={{ $gap: '2rem' }}>保存</Button>`。

两者同时存在时，显式 `$styleConfig` 的同名字段优先，包括值为 `undefined` 的字段。Controller 通过 `props('$styleConfig')` 干预同一份配置；普通 `styleConfig` 和配置内普通 `gap` 不属于 Button 当前输入。

## Variant 输入轮廓

Button 有四个 Variant 分组：

- appearance（外观形式）：`filled`、`outlined`、`plain`。
- tone（动作的语义基调）：`danger`；原 accent 退出。
- emphasis（整体存在感）：`soft`、`strong`；不绑定透明、实底等实现方式。
- size：`small`、`large`、`xlarge`

具体 Variant 已知时优先使用确定描述词：

```tsx
<Button strong filled large>
  保存
</Button>
```

具体 Variant 会变化时使用不定字段：

```tsx
<Button appearance={appearance} tone={tone} emphasis={emphasis} size={size}>
  保存
</Button>
```

确定描述词让阅读者直接看到选择结果；不定字段让阅读者先看到“这一分类是不定的”。两种输入都可以响应式变化。分组字段一旦声明便接管同组输入，即使当前值是 `undefined`。同组冲突只警告，不中断运行。

省略分组时，原始选择为 `undefined`，不建立 `normal`、`neutral` 或 `medium` 候选。组件的公开映射表 `buttonMapping` 定义于 [Button.mapping.ts](../../src/components/kits/Button/Button.mapping.ts)，其中 `appearance.undefined` 初始为 `outlined`，应用可以在生成组件前更改：

```ts
import { buttonMapping } from '@edsolater/uikit'

Object.assign(buttonMapping.appearance, { undefined: 'filled' })
```

映射能力位于独立的 [variantPropsMapping.ts](../../src/components/kits/utils/variantPropsMapping.ts)，由 `createVariantPropsParser` 的第二参数接入整份组件表，按分组名读取子表，再以 `String(原始值)` 查询属性，其他 Kit 也可使用。映射只决定 DOM 输出，`selectedVariants` 与 `createShadowProps` 接收的 Source 保留原始选择；未命中映射时原样输出。`buttonMapping` 是普通对象字面量，使用 `as const` 保留字面量类型；它没有运行时冻结，也不主动触发响应式更新。

Variant 描述组件的分类选择；每个分组单选，不同分组可以组合，例如 `<Button danger strong filled>`。tone 表达动作性质，emphasis 表达存在感，appearance 表达外观，三者不互相推导。

Status 独立描述组件当前成立的情况，`loading` 与 `disabled` 可以同时成立。两类输入都支持响应式变化；区别在表达的职责，不在值是否能改变。

## Status 输入轮廓

`loading` 和 `disabled` 是独立字段，可以同时成立：

```tsx
<Button loading={isSaving} disabled={cannotSave}>
  保存
</Button>
```

Status 的初始声明来自 Props。已声明 loading 或 disabled 的实例可以通过 `button.props('loading').set(true)` 或 `button.props('disabled').set(true)` 临时干预。通用输入干预不回写上游，后续来源变化沿原生可写计算继续到达缓冲。Button 负责呈现相应的状态。

构建时必须通过 Props 表达初始界面，Controller 用于回调、生命周期中的特殊情况，或 Props 表达非常迂回的复杂需求。对已登记且均声明 loading 的实例，可用 `getControllers(Button).forEach(button => button.props('loading').set(true))`。顶层 `loading`、`disabled` 提供组件状态读取，`setStatus` 和 `hasStatus` 提供组件自己的状态操作与判断；只有未由外部声明的状态接受 `setStatus` 修改。这两种机制彼此独立，输入来源通过计算图驱动状态，状态操作不回写输入。实例集合按 [Kit 交付契约](../reference/Kit.md#实例引用与集合)登记。

## 稳定输出

- appearance、tone、emphasis、size 分别输出到 `data-appearance`、`data-tone`、`data-emphasis`、`data-size`，不再输出 `data-variant`。
- 当前 Status 合并到 `data-status`。
- loading 同步到 `aria-busy`。
- disabled 同步到原生 `disabled`。
- `label` 同步到 `aria-label`。

## 边界

应用通过 UIKitRoot 接入基础样式与样式宿主。Button 静态导入样式模块，模块加载时登记规则；UIKitRoot 在读取子内容前统一提交。Button 自身渲染不重复登记或编译，卸载 Button 不移除文档级静态样式。只使用底层 Style System 时，由调用方安排宿主与挂载。样式组合与变量覆盖见 [Style System 架构](../../src/style-system/architecture.md#button-接入)。

- Button 不内建 validator、validIf 或 enabled 判断协议。
- Button 不提供 href、target 或导航语义。
- Button 不提供 icon props；图标属于 children。
- Button 不因为视觉分类而建立运行时 Profile；分类由类型、解析器声明、注释和 DOM 属性共同表达。

## 样式定义与局部消费

Button 在根 Piv 的 `style` 中将 Variant 和 Status 的选中来源交给对应 Token。当前按钮及采用这些环境的后代可以读取它们。加载时提供 1，空闲时提供 0。禁用时提供 1，解除时撤销覆盖，浏览器继续判断 `:disabled`，包括禁用的 fieldset。DOM 描述沿用同一批来源，独立改写属性不改变呈现。filled 使用填充背景，outlined 保留浅底及可见轮廓，plain 常态透明且无边界。soft、普通、strong 依次提高整颗按钮的存在感，文字和图形内容一起变化；强调不改变外观形式、语气或尺寸。当前视觉配方使用整体透明度 0.7、0.9、1，这些数值由组件样式定义，不属于 Props 固定契约。禁用时各档透明度继续按同一比例降低。`plain` 用 `revert-rule` 让同层的页面间距与最小高度重新生效。

以下列出公开颜色 Token 的复用示例，供内容引用或作为新定义的输入；完整公开清单见 [Button 设计规格](../../src/components/kits/Button/Button.spec.md)。这些 Token 由 Button 自身消费并在 address 自动定义：

| Token              | 定义内容                       | 复用方式           |
| ------------------ | ------------------------------ | ------------------ |
| buttonColorSource  | 背景、语气文字和边界共用的基色 | 内容引用、定义复用 |
| buttonSurfaceColor | 最终背景色                     | 内容引用、定义复用 |
| buttonContentColor | 最终内容色                     | 内容引用、定义复用 |

```mermaid
flowchart LR
  V[Button 自身 Token 定义] --> R[属性消费与原生条件供值]
  Inputs[Variant 和 Status 来源] --> Env[根 Piv 的实例环境]
  Env --> Inline[当前按钮的内联变量]
  Caller[调用方独立 Token] --> Local[明确选择属性消费]
  Tools[Style System 通用工具] --> R
  R --> CSS[编译与挂载 CSS]
  Local --> CSS
```

主体定义与分类交集都在 [Button.style.ts](../../src/components/kits/Button/Button.style.ts) 的 Token state 中，rules 不再给这些 Token 重新赋值。混色参数不分别包装成控制点；尺寸、间距、阴影和存在感也在组件地址处理自身状态。elevation 使用 buttonBoxShadow 和 buttonOpacity 设置阴影与整体不透明度，clickable 负责过渡动画。

局部定制创建新 Token，使用对象属性或 [Key, token] 明确接入按钮属性。直接创建新 Token 不会替换组件已有引用。手动 declare 和 [existingToken, value] 仍可执行，但属于 dangerous 操作，不作运行时或类型拦截，不作为正常定制模板。定义与消费登记后由应用挂载 CSS，不自动插入样式。
