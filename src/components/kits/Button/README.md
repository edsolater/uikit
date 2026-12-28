# Button · 执行动作

使用组件库时从 `@edsolater/uikit` 导入。仓库内其他领域通过 [Button 正式入口](./index.ts) 使用组件、类型、样式和映射配置。

[示例入口](./examples/index.ts) 仅供本地开发，向示例面板和浏览器测试提供 `AppearanceAndStateExample`。正式入口和组件库均不导出示例。

[组件实现](./Component.tsx) · [输入声明](./props.ts) · [样式](./styles.ts) · [映射配置](./mapping.ts)

## Command

| 调用或地址 | 作用 |
| --- | --- |
| `runCommand('Button.setStatus', ['loading', true])` | 设置创建时未由外部声明的 loading 或 disabled。第二个参数接受布尔值或 undefined |
| `runCommand('Button.hasStatus', ['disabled'])` | 取得指定状态的布尔 Source |
| `runCommand('Button.click')` | 提供 `onClick` 后可用，激活按钮 |

通用入口 `Button.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `filled` | `boolean` | 固定选项 |
| `outlined` | `boolean` | 固定选项 |
| `plain` | `boolean` | 固定选项 |
| `appearance` | `"filled" \| "outlined" \| "plain"` | 外观分组 |
| `strong` | `boolean` | 固定选项 |
| `soft` | `boolean` | 固定选项 |
| `emphasis` | `"strong" \| "soft"` | 强调程度 |
| `danger` | `boolean` | 固定选项 |
| `tone` | `"danger"` | 语气分组 |
| `small` | `boolean` | 固定选项 |
| `large` | `boolean` | 固定选项 |
| `xlarge` | `boolean` | 固定选项 |
| `size` | `"small" \| "large" \| "xlarge"` | 尺寸分组 |
| `loading` | `boolean` | 加载状态 |
| `disabled` | `boolean` | 禁用状态 |
| `onClick` | `EventListenerInput<"click">` | 用户执行这个按钮动作时触发。Button 在内部把它翻译成 Piv 的 click 事件声明。 |

样式配置可直接写成 `$gap`。

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

从 `@edsolater/uikit` 导入，也可通过 `ButtonStyleTokens` 读取。

`buttonColorSource`、`buttonSurfaceColor`、`buttonContentColor`、`buttonBoundaryColor`、`buttonBorderColor`、`buttonBorderWidth`、`buttonRadius`、`buttonTextSize`、`buttonFontWeight`、`buttonMinHeight`、`buttonGap`、`buttonPaddingBlock`、`buttonPaddingInline`、`buttonBoxShadow`、`buttonOpacitySource`、`buttonOpacity`

[样式内部使用](./styles.ts)的 Token 有 `appearance`、`tone`、`loading`。

## 实例与整体控制

每个 Button 实例都有 Controller，命令无需 ref 即可执行。创建时提供有效组件 ref 或通用函数式子内容才登记到 getControllers(Button)。字段视图按需创建，ref 接收 ButtonController，domRef 独立接收真实按钮。

Controller 的 `props` 是 Kit 提供的通用输入干预入口；顶层的 `loading`、`disabled`、`setStatus` 和 `hasStatus` 是 Button 公开的组件能力。二者是不同机制，Kit 不根据同名字段建立联系。状态解析器在创建 State 时连接输入来源，组件状态操作不回写 `props`，Button 不通过 Effect 复制状态。

Kit 消费组件 ref，`button.props('ref')` 交付只读 State。写入已声明的可控字段时，Controller 修改实例本地的输入。构建和初始输入使用 Props；特殊运行期回调通过 `button.props('loading').set(true)` 干预输入，通过 `button.setStatus?.('loading', true)` 操作组件内部状态，通过 `val(button.loading)` 读取组件状态。已由外部声明的状态不接受 `setStatus` 接管，但通用 Props 入口仍可干预其输入；传入可写 State 时，指令转交给该 State。函数输入更新使用 `button.props('onClick').set(() => nextCallback)`。

缺省分组工厂提供的分类字段可以在运行期写入，组件内部状态仍由状态解析器管理。as 固定、if 初始存在性、插件与 domRef 等按原创建阶段消费，不因写 State 重放已经执行的动作。组件 ref 接收器替换则由外层清理旧引用并交付同一 Controller。

若集合中的每个目标都声明 loading，`getControllers(Button).forEach(button => button.props('loading').set(true))` 干预这些实例的输入，`getControllers(Button).setStatus('loading', true)` 使用各实例的组件状态操作；普通按钮不进入集合。`getControllers(Button).loading.map(state => val(state))` 读取组件状态，`getControllers(Button).map(button => val(button.props('loading')))` 读取被干预的输入。整体命令不保留给未来实例，style 仍公开同一 Token 集合。

FNKit 的 `createVirtualBatchAccessor(controllers)` 直接接收 Controller 集合，创建以函数为 target、Array.prototype 为原型的批量访问器，支持 Array.from、length、数字索引及数组操作；FNKit isArray 返回 true，原生 Array.isArray 返回 false。数组固有成员优先于同名实例成员，直接绑定本次映射快照，保留原生参数和原生返回值；例如 map 返回普通数组，不继续包装批量访问器。数组操作不登记、注销或回写 Controller。Kit 按组件函数登记实例集合。`ButtonStyleTokens` 直接公开原 Token，排除样式解释表 `buttonStyleConfig` 及局部环境 `appearance`、`tone`、`loading`。业务核心不管理 registry 或 Marker。创建时提供有效 ref 或通用函数式 children 的实例进入集合，有 ref 时交付同一个 Controller，register 返回注销动作，由 kit 在组件作用域登记 onCleanup 执行。if 关闭只清理 DOM 引用，组件 ref 与整体控制继续有效，隐藏期间的状态操作在重新显示时体现；Button 真正销毁才注销并释放组件引用。整体操作不保存给未来实例。

## 分类契约与样式

组件 API 使用 appearance、tone、emphasis、size 四组分类。styles.ts 消费这些分类：filled 使用填充背景及对应内容色，outlined 保留浅底和可见轮廓，plain 常态透明且无边界；danger 选择危险配色。emphasis 调整整颗按钮的存在感，包含文字与图形内容，不改变外观形式和尺寸。

- `emphasis` 表达组件整体的存在感，取值为 `soft`、`strong`；直接属性使用同名描述词，省略时为普通表现。不规定透明、实底或边框等实现方式。
- `tone` 表达动作的语义基调，当前确定的标记为 `danger`；原 `accent` 退出。其他候选以后讨论。
- Variant 描述组件的分类选择，分组内单选，分组之间可以组合，例如 `danger` 与 `strong`。Status 独立描述当前成立的情况，多个状态可以叠加。两者都允许响应式变化。
- `appearance` 表达外观形式，取值为 `filled`、`outlined`、`plain`。原始选择省略时仍为 `undefined`，由公开映射表转换成外观输出，初始映射为 `outlined`。
- `plain` 将外边距、内边距和最小高度交给所在页面的 CSS。页面沿用 UIKit 原生控件基准时，按钮内边距为 `0.5em 0.875em`，随字号变化。切换为 `filled` 或 `outlined` 时，Button 应用该尺寸的最小高度及内边距。

## 样式来源与公开控制点

[styles.ts](./styles.ts) 定义环境和样式。Button 在最外层 Piv 的 `style` 中用 `declareTokenStyles` 以注册的 `appearance`、`size`、`emphasis`、`tone`、`loading`、`disabled` 为键，将 `selectedVariants` 与 `statusSources` 的字段交给对应 Token。Piv 按字段读取来源。加载时为 1，空闲时为 0。禁用时提供 1，解除时撤销覆盖，浏览器继续判断 `:disabled`，包括禁用 fieldset。悬停、按压和可见焦点按消费位置匹配。DOM 描述保留独立输出，单独改写这些属性不会改变按钮样式。

`plain` 在外距、内距和最小高度声明中选择 `revert-rule`，恢复同层页面规则。目标浏览器须支持 CSS `if()`、样式查询与 `revert-rule`，已验证 Edge 159。

Button 背景配方直接引用 surfaceColor，普通内容引用 contentColor；主题来源的实际 CSS 变化继续传递给消费者。buttonColorSource 提供基色，buttonSurfaceColor、buttonContentColor、buttonBoundaryColor 分别表达背景、内容和边界；需要声明的 Token 在显式 address 或当前 AST 消费地址建立定义，无须额外注入组件地址。表达式保留来源引用，rules 只消费属性，不再在其他位置给这些 Token 赋值。

公开 Token 在 [styles.ts](./styles.ts) 独立命名并导出，外界可以读取定义、组合当前值引用、创建自己的派生定义，或通过 modify 在明确范围加工。控制包括读取和复用，不要求给 Token 增加可写接口，也不根据组件内部的消费次数决定是否公开。

组件独有且具有稳定视觉含义的控制量独立命名并公开，包括颜色、字号、字重、尺度、内容间隔、两向 padding、阴影和透明度。Source 表达独立来源阶段，不能与最终结果混同。取舍依据见[样式书写的一些权衡建议](../../../style-system/docs/样式书写的一些权衡建议.md)。

| 导出 Token            | 职责与值来源                                       | 参与的 CSS 或后续定义                       |
| --------------------- | -------------------------------------------------- | ------------------------------------------- |
| `buttonColorSource`   | brandColor 与危险语气的 badColor，包含交互颜色规则 | 背景、内容、边界和焦点颜色的来源            |
| `buttonSurfaceColor`  | 基色与 surfaceColor 的混色，包含外观差异           | `background-color`                          |
| `buttonContentColor`  | contentColor、语气基色与填充外观的 paperColor      | `color`                                     |
| `buttonBoundaryColor` | 基色的边界颜色配方                                 | `outline` 的颜色及 buttonBorderColor 的材料 |
| `buttonBorderColor`   | 普通透明边界，outlined 选择 buttonBoundaryColor    | `border-color`                              |
| `buttonTextSize`      | textSize 及其尺寸状态                              | `font-size`                                 |
| `buttonFontWeight`    | 基于 fontWeight 的按钮字重                         | `font-weight`                               |
| `buttonMinHeight`     | controlSize 及其尺寸状态                           | `min-height`                                |
| `buttonGap`           | baseSpace 及其尺寸状态                             | `gap`                                       |
| `buttonPaddingBlock`  | 间距基准与组件尺寸差异                             | `padding` 的上下值                          |
| `buttonPaddingInline` | 间距基准的横向比例与组件尺寸差异                   | `padding` 的左右值                          |
| `buttonBoxShadow`     | 基础阴影材料与外观、交互、禁用差异                 | `box-shadow`                                |
| `buttonOpacitySource` | 强调选择后、禁用缩放前的独立透明度阶段             | 外部引用及 buttonOpacity 的基础内容         |
| `buttonOpacity`       | 强调透明度与禁用缩放共同决定的有效透明度           | `opacity`                                   |

这些控制点使 rules 直接表达属性与角色的对应。固定字体继承、行高、圆角、边框形式和光标反馈等内部规则仍可内联，不为每个常量另建公开 Token。

控制量统一先定义导出，再在 rules 中引用；默认比例由组件维护，不取消外部独立控制。间隔与两向 padding 在按钮地址接收尺寸状态，上下 padding 仅覆盖与共享间距不同的超大档。buttonOpacitySource 保留强调选择后的完整阶段，buttonOpacity 在此基础上处理禁用缩放，两者均可独立引用。

局部独立定制也可以创建自己的 Token，在匹配按钮的 CSS 属性中消费。手动 declare 保留为 dangerous 操作，不是公开控制点的默认使用方式；调用方自行承担层叠和状态交集后果。

主题不是整颗按钮的单一染色开关：filled 常态使用语气实底，文字保留对比来源。危险语气使用固定的 badColor 引用，不另加工 hover、active 颜色；交互位移和禁用反馈仍各自生效。全局变化不能压掉区域或组件显式覆盖，也不能令危险 filled 回到普通来源。

使用例见[按钮主题与局部控制](../../../style-system/docs/从按钮需求组合样式.md#共用主题来源还是定义自己的局部样式)，结果边界见[共享主题与组件颜色控制.md](../../../style-system/docs/behaviors/共享主题与组件颜色控制.md)。

## 组件定义

`Button` 是当前界面中可独立识别的命令入口。它渲染原生 `button`，内置 `clickable`，通过 `onClick` 交付激活。

```txt
Button = command + content + clickable + Variant Props + Status Props
```

- `children` 是用户看到的动作内容。
- `label` 是动作名；纯图形按钮必须提供，最终映射到 `aria-label`。
- appearance、tone、emphasis、size 是四个独立的 Variant 分组。
- loading、disabled 是可以同时成立的 Status。

## 选择规则

- 保存、确认、取消、清除、删除、复制、刷新、重试、导出等当前位置命令使用 `Button`。
- 需要给已有内容本身接入点击时，保留表达内容用途的组件，并用 [`clickable`](../../plugins/kits/clickable/clickable.spec.md) 接入点击和键盘激活。
- 改变 URL、路由、页面位置、外链或锚点时使用 `Link`。
- 输入或修改值时使用 `Input` 或其他表单控件。
- 切换持续布尔状态时使用 Switch 或 Checkbox 类组件。
- 展示状态、分类、标签或徽章时，按信息用途选用展示组件。

组件选择依据界面用途。原生元素或 ARIA 角色向辅助技术说明操作类型，调用方为目标提供可访问名称和适用的交互状态。以 Launcher 为例，端口文字仍由 `Text` 展示，点击它会展开「自定义端口」。该入口通过 `clickable` 接入点击，并用 `role="button"` 和 `aria-expanded` 表达操作与状态。「启动并打开」承担独立命令，使用 `Button`。

## 常用写法

```tsx
<Button>关闭</Button>
<Button strong filled>保存</Button>
<Button plain>清空</Button>
<Button danger plain>移除</Button>
<Button danger strong filled>确认删除</Button>
<Button loading>提交</Button>
<Button disabled>提交</Button>
<Button label="关闭"><CloseIcon /></Button>
```

确定描述词直接形成代码的阅读轮廓。只有具体值会变化时，才使用分组字段：

```tsx
<Button
  size={buttonSize}
  appearance={buttonAppearance}
  tone={buttonTone}
  emphasis={buttonEmphasis}
>
  动态按钮
</Button>
```

## Props 契约

```ts
interface ButtonProps
  extends
    PivProps<'button'>,
    VariantProps<'appearance', 'filled' | 'outlined' | 'plain'>,
    VariantProps<'tone', 'danger'>,
    VariantProps<'emphasis', 'soft' | 'strong'>,
    VariantProps<'size', 'small' | 'large' | 'xlarge'>,
    StatusProps<'loading' | 'disabled'> {
  label?: Source<string | undefined>
  onClick?: EventListenerInput<'click'>
}
```

### Variant Props

| 分组     | 确定描述词                    | 不定字段     | 省略时                                  |
| -------- | ----------------------------- | ------------ | --------------------------------------- |
| 外观形式 | `filled`、`outlined`、`plain` | `appearance` | 原始值 `undefined`；初始输出 `outlined` |
| 语义基调 | `danger`                      | `tone`       | 普通性质                                |
| 存在感   | `soft`、`strong`              | `emphasis`   | 普通表现                                |
| 物理尺寸 | `small`、`large`、`xlarge`    | `size`       | 默认尺寸                                |

- 确定描述词的值是 `Source<boolean | undefined>`，适合具体 Variant 已知、只需决定是否存在的场景。
- 不定字段的值是对应候选的 `Source`，适合具体 Variant 会变化的场景。
- 不定字段按“是否声明”接管整个分组；即使当前值是 `undefined`，也不会回落到同组确定描述词。
- 同组输入冲突会给出详细警告，但不会让组件崩溃。
- 同一 Variant 分组按单选解析，不同组可以同时成立。
- 原始选择默认是 `undefined`，不存在 `normal`、`neutral`、`medium` 这类默认候选。映射只改变 DOM 输出，解析器的 `details` 和 `effect` 保留原始选择。

### Status Props

- `loading` 表示动作已经触发并等待结果，同时输出 `aria-busy`。
- `disabled` 表示动作当前不可触发，同时设置原生 `disabled`。
- 两个状态可以同时成立，最终共同进入 `data-status`。
- 状态字段同样接受 `Source<boolean | undefined>`。
- 外部一旦声明某个状态字段，该字段由外部持续控制；组件内部对该状态的更改保持无效且不报错。
- Button 接收状态，但不判断状态为什么成立。

## Variant 选择

### Appearance

- `filled`：填充形式。
- `outlined`：轮廓形式。
- `plain`：无边界形式。
- 外观形式不决定存在感，可以独立组合 `strong` 或 `soft`。

`buttonMapping` 定义于 [mapping.ts](./mapping.ts)，是组件的公开配置对象；每个分组使用一个子表，原始值通过 `String()` 转为属性名。初始配置为：

```ts
export const buttonMapping = {
  appearance: { undefined: 'outlined' },
} as const
```

应用可在生成组件前通过 `Object.assign(buttonMapping.appearance, { undefined: 'filled' })` 更改默认输出。未配置的候选原样输出。`as const` 保留字面量类型，不冻结运行时对象；普通对象修改不主动触发响应式更新。外观候选类型 `ButtonAppearance` 属于 `props.ts`，不由映射表定义。

### Tone

- `danger`：删除、移除、重置、撤销权限等破坏性动作。
- tone 不决定存在感或外观；danger 可以与 strong、soft 及外观候选独立组合。

### Emphasis

- `soft`：降低组件整体存在感。
- `strong`：提高组件整体存在感。
- 省略：普通表现。
- 不规定透明、实底、边框等具体实现，也不等同于颜色材料中的同名成员。

### Size

- `small`：工具栏、表格行、弹窗角落和高密度区域。
- `large`：需要更宽松尺度或更大命中面积的区域。
- `xlarge`：需要更大命中面积的主入口。
- size 是物理尺寸档位，不是任意 CSS 尺寸值。

## 原生能力与边界

- Button 最终只输出一个原生 `button`。
- 默认 `type="button"`作为低优先级声明；提交和重置通过 `htmlProps` 明确传入，沿原生 HTML 字段的动态值语义消费。
- 原生 button 的 `name` attribute 使用 `htmlProps.name`，不使用顶层 `label`。
- 不提供 `variant`、`shape`、`href`、`target`、`icon`、`trailingIcon`、`enabled`、`validIf` 或 `validator`。
- 图标属于 `children`；导航属于 Link；状态判断属于外部业务。

## 输出协议

- Variant 分组分别输出 `data-appearance`、`data-tone`、`data-emphasis`、`data-size`；不输出旧 `data-variant`。
- 当前成立的 Status 合并输出到 `data-status`，以空格分隔。
- `loading` 同步 `aria-busy`，`disabled` 同步原生 `disabled`。组件分别向 DOM 输出和实例样式交付同一批状态来源。
