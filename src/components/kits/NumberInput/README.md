# NumberInput · 编辑与调整数字

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

| 调用或地址 | 作用 |
| --- | --- |
| `runCommand('NumberInput.stepUp')` | 按步长增加 |
| `runCommand('NumberInput.stepDown')` | 按步长减少 |
| `runCommand('NumberInput.commit')` | 提交可编辑输入框的草稿。该操作优先于 onCommit 的默认映射 |
| `runCommand('NumberInput.focus')` | 聚焦输入框 |
| `runCommand('NumberInput.blur')` | 移出焦点 |
| `runCommand('NumberInput.input', [value, valid])` | 由必填回调 `onInput` 登记，直接调用回调 |

通用入口 `NumberInput.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `size` | `"compact" \| "standard" \| "fluid"` | 默认宽度、紧凑宽度或填满已分配宽度。 |
| `value` 必填 | `string` | 调用方持有的数字串，空串表示未填写。 |
| `min` | `number` | 原生有效值的下界。 |
| `max` | `number` | 原生有效值的上界。 |
| `sliderMin` | `number` | 背景调值的下界，独立于手输验证范围。 |
| `sliderMax` | `number` | 背景调值的上界，独立于手输验证范围。 |
| `mode` | `NumberInputMode` | 可选整数模式。 |
| `step` | `NumberInputStep` | 拖动、上下方向键和滚轮共用的步长，可显式覆盖修饰键的默认倍率。 |
| `inputStep` | `number \| "any"` | 原生箭头步进和步长验证。整数模式始终使用 1。 |
| `pattern` | `RegExp` | 使用原始数字串进行额外验证的正则。 |
| `acceptValue` | `((value: number, text: string) => boolean)` | 结合数字与原始文本执行额外验证。 |
| `showSlider` | `boolean` | 默认显示背景进度且允许在输入框上拖动，显式 false 时关闭。 |
| `required` | `boolean` | 是否必填，开启后空串不能通过校验。 |
| `disabled` | `boolean` | 停止编辑和调值。 |
| `commitOnBlur` | `boolean` | 未显式关闭时，离开输入框会尝试提交。 |
| `inputRef` | `((input: HTMLInputElement) => void)` | 接收真实数字输入节点。 |
| `formatValue` | `((value: string) => string)` | 格式化失焦后的显示值。 |
| `onInput` 必填 | `(value: string, valid: boolean) => void` | 接收用户编辑结果，由调用方决定是否写回。 |
| `onDragPreview` | `(value: string \| undefined) => void` | 拖动值变化时通知临时数值，取消时通知 undefined。 |
| `onCommit` | `((value: string) => void)` | 提交已通过校验的输入。 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `children`、`label`、`as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

从 `@edsolater/uikit` 导入。

`numberInputWidth`、`numberInputMinHeight`、`numberInputPaddingInline`、`numberInputRadius`、`numberInputBackground`、`numberInputBorderColor`、`numberInputFillColor`、`numberInputContentColor`、`numberInputCaretColor`

[样式内部使用](./styles.ts)的 Token 有 `numberSize`、`numberSlider`、`negative`、`progress`、`fillDirection`。

NumberInput 用原生数字框接收数字串，支持键入、方向键和滚轮调值，默认显示背景进度，并允许直接在输入框上拖动。业务值由调用方持有，组件在输入时通知变化，在有效提交时通知结果。字段标题可由 `Field` 或 `Label` 提供。

## 绑定 State

```tsx
import { createState, Field, NumberInput } from '@edsolater/uikit'

const price = createState('2.5')

;<Field label="单价">
  <NumberInput value={price} min={0} step={0.1} onInput={price.set} />
</Field>
```

`value` 接受可持续更新的 `Source<string>`。`onInput(text, valid)` 交付编辑结果和真实原生控件的有效性，调用方可选择是否写回 State。空串表示未填写。通过 `id` 或 `Field` 将标题关联到实际输入节点。`label` 还可作为实例的无障碍名称和定位框名称。

键入期间保留小数中间态、尾零和超出范围的原文。回调交付原生输入能读取的字符串和有效性。调用方尚未写回，或写回同一次通知的值时，草稿继续显示。来源替换为不同的值时，输入框采用新值。`formatValue` 仅在未聚焦时改变显示，例如将 `2.5` 格式化为 `2.50`。它的返回值必须是原生数字框接受的数字串。

`formatValue`、`acceptValue` 接受函数或持有函数的 Source；读取来源只取得函数数据，格式化与校验时才调用。实例 Controller 可替换这些配置，函数写入使用 `controller.props('formatValue').set(() => nextFormat)`，保留 State 的更新函数语义。

## 输入规则与提交

| 声明 | 行为 |
| --- | --- |
| `min`、`max`、`required` | 交给原生输入检查范围和必填。 |
| `mode` | `positive` 接受正整数，`natural` 接受非负整数，`negative` 接受负整数。显式下界向上取整，上界向下取整，并遵守模式的符号边界。 |
| `step` | 基础步长默认 1。滚轮、上下方向键和拖动共用这套步长。可传数字，或用 `{ default, 'shift+', 'alt+', 'shift+alt+' }` 显式覆盖各修饰键。 |
| `inputStep` | 控制原生箭头步进和步长验证，支持 `'any'`。未指定时为默认交互步长的十分之一，整数模式始终为 1。 |
| `pattern`、`acceptValue` | 额外检查原始数字串。`acceptValue` 同时取得数值和原文。回调替换、外部值或正则变化会更新当前有效性。 |

未显式配置时，Shift 使用当前基础步长的 10 倍，Alt 使用十分之一，Shift+Alt 沿用 Alt 的行为。显式配置的对应步长优先，基础步长变化时只有缺省倍率随之变化。整数模式将调值步长四舍五入为至少 1 的整数。

滚轮、方向键和拖动得到的数值按基础与显式步长中最细精度的十分之一去掉浮点尾巴。手动键入的文本在提交时先做原生校验。没有整数模式或额外文本校验时，有效提交可收束等值写法，例如 `1.00` 提交为 `1`。

Enter、默认的失焦以及拖动松手都会尝试提交。提交调用原生 `reportValidity()`，验证通过后才调用 `onCommit(text)`。可用 `commitOnBlur={false}` 关闭失焦提交。Enter 只提交当前控件，不触发额外的表单提交。

## 背景进度和拖动

原生数字框覆盖外框内侧，原生箭头位于输入框右端。外框的填充只显示当前数值。传入 `showSlider={false}` 可关闭拖动和填充。`sliderMin`、`sliderMax` 指定调值范围，省略时采用实际输入边界，再使用默认 `0` 到 `100`。负数模式默认使用 `-100` 到 `-1`，从右侧填充。整数模式下背景范围也遵守模式与输入边界。

- 短按可聚焦并按原生方式放置光标。按住 Alt 再按下可拖选文字；拖动已开始后再按 Alt 则切换为细调。箭头继续执行原生步进。
- 在输入框内按下并移动满 4px 后开始预览，此时暂停键入。已有值时，向右每 8px 增加一个步长，向左同量减少。向上增加、向下减少，纵向速度是横向的 10 倍，斜向拖动把两轴变化相加。从空值开始拖动时，按指针横向位置映射至范围，并按步长取整。
- 拖动中显示预览，可通过 `onDragPreview` 观察变化。松手时发布一次编辑结果并尝试提交。取消或丢失指针捕获时撤销预览，不发布编辑结果。松手后未继续编辑的失焦不重复提交。
- 上下方向键按同一步长调值，左右方向键保留原生编辑行为。数字框聚焦且鼠标位于控件内时，滚轮向上增加、向下减少。Ctrl 加滚轮留给浏览器；未聚焦时保留页面滚动。

## 外观与结构查看

原生 editor 通过 typeable 组合的 focusable 提供真实焦点轮廓，不再清除这项默认外观。根边框颜色和调值填充仍表达 NumberInput 自己的状态，不额外创建第二份焦点状态或私有光环。

`size` 为 `standard`、`compact` 或 `fluid`，分别使用标准宽度、紧凑宽度或已分配的宽度。颜色、边界、圆角与间距由 UIKit 主题和 NumberInput 的公开样式 Token 提供。结构查看标记整个 NumberInput，开启时数字和光标暂时透明，实际值、身份和布局保留。

运行 `bun run dev` 后打开 `/examples/number-input`，可体验普通小数、负数框内拖动和自定义校验。
