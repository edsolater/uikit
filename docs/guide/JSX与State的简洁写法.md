# JSX 与 State 的简洁写法

编写和审查组件时，优先传递 State 或其他 Source，让真正消费值的地方负责读取。Piv 已支持响应式属性和 Source 自动取值，充分使用这些能力，可以减少 JSX 中的 `val()`、派生 State 和转接函数。

[保持无知](./保持无知.md)是优雅写法的**必要不充分条件**。例如 `source(price, n => n * 2)` 把可继续传递的金额表达为静态、动态或异步来源。如果只在一个响应式 JSX 位置显示，`<Text>{val(price) * 2}</Text>` 已经清楚。业务仍要决定何时显示当前报价，何时用 `slice(price)` 固定提交订单采用的报价。

同一实例的 Props 字段在创建时确定。JSX 可以把 Source 直接交给已声明的字段，后续更新其值。见[实例创建时固定字段](组件Props与Controller状态.md#实例创建时固定字段)。

## 写代码和审查代码时先问四个问题

**这里为什么需要 `source()`？为什么需要 `val()`？为什么需要重新建立一个 State？为什么需要一个转发函数？**

先试着去掉这一层。能直接传原始来源、字段或回调，就直接传。需要保留时，应能说清去掉它会丢失什么行为。

| 反问 | 判断依据 |
| --- | --- |
| 为什么需要 `source()`？ | 下游需要持续接收转换后的结果吗？只在一处响应式 JSX 里做运算，通常可以在该处直接计算。 |
| 为什么需要 `val()`？ | 这里已经要做判断、运算或取得操作当时的值了吗？如果还在向下传递，让消费方读取。 |
| 为什么需要重新建立一个 State？ | 它维护了什么独立状态，或共享了哪项需要缓存的计算？先看现有 State 的字段能否直接使用。 |
| 为什么需要一个转发函数？ | 它转换了参数、补充了行为，还是必须在触发时取得最新回调？同签名的原样转发通常可以省去。 |

**如果唯一理由是下游接不住原来的 Source，先审视下游的设计。** 核对接收方的类型和运行时读取逻辑，判断这项能力是否应该由它统一提供。例如 NumberInput 可以直接写 `domRef={[props.inputRef]}`，由 Piv 逐项读取引用来源。验证时要确认换接只清理发生变化的引用，其他引用保持绑定。

## 先看消费方需要什么

| 当前用途 | 写法 |
| --- | --- |
| 属性接受 Source，直接显示它的当前值 | 直接传来源，例如 Piv 的 `htmlProps={{ title }}` |
| Piv 或把 children 转交给 Piv 的组件显示子内容 | 直接写 `<Piv>{content}</Piv>`，由 Dode 在插入 DOM 前转换 |
| UI 工具函数的结果还要交给接受 Source 的消费者 | 接收 Source 并交付 Source，用 `source` 映射，用 `check` 判断 |
| 数值运算、条件判断、格式化需要当前值 | 在表达式中使用 `val()` |
| JSX 属性表达式随依赖更新 | 直接写表达式，由属性消费者追踪 |
| 多处共享一项需要缓存的派生计算 | 建立有明确用途的派生 State |
| 业务明确需要固定当时的值 | 在需要快照的位置读取，并说明快照用途 |

## UI 工具函数保留 Source

为 UI 提供显示内容、条件或属性的工具函数，只要上下游能使用 Source，就应接收 Source 并返回 Source。用 `source(input, mapper)` 映射内容，用 `check(input, predicate)` 派生布尔条件。映射或判断函数可以直接使用收到的普通值，调用处把来源交给工具，消费处把结果交给 UI。

```tsx
const hasDescription = check(props.description, description =>
  description != null && description !== false && description !== '',
)

<Show when={hasDescription}>
  <Description>{props.description}</Description>
</Show>
```

这里的工具负责判断有无说明，`Show` 消费条件，`Description` 消费原始内容。普通值可以直接映射，State 保留更新关系，Promise 在完成后映射。只在一处 JSX 使用的条件、格式化或渲染，不必再包一层 Source；在消费处用 `val()` 取得需要的值，再调用普通函数或直接计算。需要操作快照时也在实际使用位置取值。

## 对象取属性时，普通值和 State 使用同一写法

`Source<T>` 是可交付 `T` 的来源契约，普通值、State 和 Promise 都可以作为来源；State 是其中一种来源，不是与 Source 并列的另一类输入。

**读取对象字段并继续传给接受 Source 的消费者时，不必先区分普通对象和对象 State。** 普通对象交出字段值，对象 State 交出字段 State，两者都能继续传递；不需要为了统一写法而先 `val`，也不需要把每个普通对象再包装成 State。

```tsx
type HeaderConfig = { header?: { title: string } }

function renderHeader(config: HeaderConfig | State<HeaderConfig>) {
  return <Piv htmlProps={{ title: config.header?.title }} />
}
```

这一处始终写 `config.header?.title`。普通对象保持普通属性读取，State 保持字段跟随；统一写法不会把普通对象自动变成响应式数据。只有需要完成值做运算，或目标字段确实与 [State 自身成员](#state-自身占用的成员名) 重名时，才在对应位置显式取值。

Promise 的字段属于其完成值。只需显示其中一个字段时，可以让 `source` 映射完成值。Kit 的 `source` 字段在入口提供稳定节点，组件也可以继续从该节点直接取属性。

```tsx
// loadConfig() 返回 Promise<HeaderConfig>，完成后直接显示标题。
const title = source(loadConfig(), config => config.header?.title)
return <Piv>{title}</Piv>
```

## 优先使用属性的自动取值

Piv 的 id、class、style、HTML 属性和 children 在各自支持 Source 的位置自动读取 State。State 对象的字段和数组的 length 也可直接传递。

```tsx
<Piv
  id={elementId}
  class={{ selected: $selected }}
  style={{ opacity: $opacity }}
  htmlProps={{ title, 'data-count': items.length }}
>
  {title}
</Piv>
```

消费方读取时建立依赖，来源变化后更新对应 DOM。仅为向这些位置传值而添加 `val()`，会把读取责任提前到调用处。

单项数组有时还表达声明如何合并。NumberInput 的输入插件需要取得真实节点，因此写作 `domRef={[props.inputRef]}`。外部未提供回调时，列表中的空项会被忽略，插件仍能取得节点；改成 `domRef={props.inputRef}` 会显式声明 `undefined`，在合并时截断插件的低优先级引用。

Kit 把声明为 `source` 的输入作为 State 交给组件核心。例如 `props.data.length` 本身就是属性节点。公共 `$styleConfig` 也使用这个协议，因此整份配置替换时，已取得的样式字段仍会跟随更新。

### children 已由 Piv 消费时，直接交付内容

Table 的表头和正文都通过 StableCell 把子内容交给 Piv。Dode 在插入 DOM 前读取整个 children 的当前值，将单个 `bigint` 或 `symbol` 转成文本，保留已有 JSX 节点。Database 决定字段表头内容，Table 按列坐标读取。

```tsx
// 多余：把刚转换好的结果再交给同一个内容消费入口。
<TableHeader>{toJSX(props.renderHeader?.(column))}</TableHeader>

// 直接交付：渲染器返回 12n 时显示“12”，返回 JSX 时保留原节点。
<TableHeader>{props.renderHeader?.(column)}</TableHeader>
```

带来源的子内容同样直接写 `<Piv>{content}</Piv>`。若当前函数自身必须返回 JSX 值，且没有 Piv 接手，才需要显式转换，例如 `function renderCount(count: bigint): JSX.Element { return toJSX(count) }`。

## 默认不要手写 getter

在 UIKit 的组件、插件配置和声明对象里，**不要为了转发字段、藏起一段计算，或让代码看起来“更响应式”而手写 `get`**。普通属性在交接处就能看见「哪个字段交给谁」；getter 的调用处看起来只是读属性，实际却是在执行函数。只看 `body.$anchorGap`，读者无法判断它是原来的间距来源、临时值，还是另一个来源，也不知道读几次会执行几次。为了确认这些事，必须跳到定义读完整个函数，还可能沿着它调用的函数继续追。**这会大幅降低可读性；少写几行，或把逻辑挪出 JSX，都不抵消这笔成本。**

```ts
// 不要：下游读 $anchorGap 看起来是访问字段，实际每次都会执行转发函数。
const forwardedBody = { get $anchorGap() { return options.$anchorGap } }

// 直接交接：一眼看出调用方提供的间距来源原样交给浮层。
const body = { $anchorGap: options.$anchorGap }
```

**Source 的值更新，不等于配置字段换了一个 Source。** 上例传入的间距如果是 State，用 `.set(...)` 更新原 State 即可，不需要重读配置字段。确实要随条件切换上游时，由知道切换条件的一方传入明确表达该关系的 Source。不要用一个手写 getter 测试来倒推所有配置字段都必须支持换源。

### 不要把 getter 换成另一层胶水

如果函数只把同一份数据、参数或动作再转交一次，或者只是把当前消费位置的一句判断搬到别处，它没有独立职责。**判断标准是调用处能否直接看懂数据从哪来、要生效什么，而不是函数有几行。** 把 `get` 换成 `() => options.$anchorGap` 或 `state(() => options.$anchorGap)` 并没消除阅读跳转；后者还让读者猜是否真的需要派生跟踪。也不要用 `() => props.onCancel()` 转发一个同签名回调：如果不转换参数、不补充行为，也不需要在触发时重新取回调，直接传 `onCancel={props.onCancel}`。

```tsx
// 不要：为了这一处显隐，读者得先追 hasMessage 的定义才知道条件。
const hasMessage = check(props.message, Boolean)
return <Piv if={hasMessage}>{props.message}</Piv>
```

```tsx
// 条件就在消息区的入口；消息来源本身原样交给 Piv。
return <Piv if={Boolean(val(props.message))}>{props.message}</Piv>
```

有独立业务规则（如多个位置共用同一套 ID 格式）、需要共享派生结果，或确实要适配不同协议时，可以保留承担该职责的函数或 Source；不要再为它加一层纯转发。在 HTML 声明中，缺席与清空不是一回事：如果某个条件决定是否接管一组原生字段，就有条件地交付那组字段，而不是逐个用 getter 隐藏决定，也不是让字段 Source 返回 `undefined` 去模拟缺席。但如果整组声明必须等待一个异步值，并因此阻塞不相关的字段，就不能合并到整组读取里；例如调用方已经覆盖链接的 `target` 和 `rel` 时，`href` 不应再等待用不到的另开标签页偏好。

JSX 编译器生成的动态属性访问器不属于手写 getter。只有已确认的协议确实要求「读取此属性时才执行」，并且普通字段、Source 或 JSX 无法等价表达时，才在该协议的边界手写 getter，并说明不能直接交接的原因。State 与 Props 基础设施内部的读取协议属于这一类，不是业务代码的写法范例。

## 在 JSX 中直接表达计算

运算需要实际值时，把表达式写在 JSX 属性中。

```tsx
<Piv
  class={val($selected) ? 'selected' : ''}
  htmlProps={{ 'aria-rowcount': val(rows.length) + 1 }}
/>
```

编译器为组件的动态属性保留 getter，Piv 的消费者在响应式作用域中读取它。这里已有持续追踪，无需再写 `state(() => val(rows.length) + 1)`。

同样，内联 `For each` 的表达式可以由 For 自身消费。只有多个消费者共享结果、独立缓存或其他实际状态职责成立时，才增加派生 State。

```tsx
<For each={val(rows).filter(row => row.visible)}>{row => <Piv>{row.name}</Piv>}</For>
```

### 把读取留到实际消费处

下面的 title 在组件核心执行时已经成为普通值。

```tsx
const title = val(name)
return <Piv htmlProps={{ title }} />
```

若需求是持续跟随 name，直接交付来源即可。

```tsx
return <Piv htmlProps={{ title: name }} />
```

格式化也可以直接放在 JSX 里，让读取发生在属性表达式被消费时。

```tsx
return <Piv htmlProps={{ title: '名称 ' + val(name) }} />
```

## 连续取字段时，让 State 一路传到消费者

**如果眼下只是访问一个已知字段，就直接点下去。** 对象 State 的字段仍然是 State。把每一级先用 `val()` 展开，读 JSX 时就得先拆好几层括号，才能看见交给子组件的是表头样式还是列宽。

```tsx
type Config = { header?: Source<{ title: string } | undefined> }
const config = createState<Config | undefined>(undefined)

// 两种写法交付同一个标题。用属性链就能看出它属于表头。
const before = <Piv htmlProps={{ title: val(val(config)?.header)?.title }} />
const after = <Piv htmlProps={{ title: config.header.title }} />
```

`config.header.title` 一直是 State。配置从缺失变为有值再被清空时，同一字段节点会依次交付 `undefined`、标题和 `undefined`。业务字段名保存在变量里时也可以直接写方括号。以表格的列宽为例，原来需要逐层展开配置。

```tsx
// 逐层取值，把表头和列宽的业务关系埋在读取细节里。
<TableHeader
  $styleConfig={val(props.$styleConfig)?.$headerStyleConfig}
  $width={val(val(props.$styleConfig)?.$columnWidths)?.[key]}
/>
```

Kit 已交付配置 State，表头可以直接接收固定字段。表头和正文共用的列宽来源也可以保留一个局部名字。

```tsx
const config = props.$styleConfig
const widths = config?.$columnWidths
return <TableHeader $styleConfig={config?.$headerStyleConfig} $width={widths?.[key]} />
```

`key` 可以是 `name`、`amount` 等业务列键。`widths?.[key]` 取得的仍是字段 State，子组件消费它时会读到最新列宽。计算轨道需要具体值时，只在选中的叶子上读一次 `val(widths?.[key])`。

同一来源无条件连写两次 `val(val(source))` 只需保留一次。运算、比较或向接收普通值的业务函数传参时，再用 `val` 读取这个位置需要的完成值。

```ts
const next = val(count) + 1 // val(val(count)) + 1 中的第二次读取没有新来源。
```

### 不用理论冲突否定已知字段的直接访问

先从数据类型、列声明和实际调用确定 `key` 的取值。例如列键是 `name`、`amount` 时，`widths?.[key]` 可以直接交付字段 State；没有与 State 成员重名，就不需要额外写成 `val(widths)?.[key]`。链路越长，逐层取值越容易掩盖业务关系。

**典型误判：因为 State 不能覆盖所有可能的键，就认定当前已知字段也不能直接访问。** “理论上可能出现 `set`”或“不是 100% 完美支持”都不能单独成为保留 `val` 的理由。应证明当前键域内的写法成立，不要求它同时解决无关的特殊键。

State 的操作成员与业务数据字段用途不同，命名和说明应能区分二者。如果确实同名，先说明清楚字段身份、命名边界和访问方式；需要读取同名原始数据时，在该处使用 `val(data)[key]`。不要让局部命名问题变成所有 JSX 都必须承担的取值步骤。

```tsx
const data = state({ name: '系列', set: '基础组' })
return <Piv htmlProps={{ title: data.name }}>{val(data).set}</Piv>
```

大表的默认单元格可以直接显示行中已有的字段。写成 `record[key]` 会为这一行每个访问过的列创建并缓存字段 State。只在 JSX 终端显示一次时，读取行后把原字段交给 Piv 即可。行替换会更新内容，字段本身若是 State，也会继续跟随。

```tsx
// record 是这行的 State，字段可能是普通值，也可能是已有的 Source。
<Piv>{val(record)[key]}</Piv>
```

### State 自身占用的成员名

当前代理优先返回实例、原型及已安装插件的成员。业务字段避开下列名字时，直接使用点访问或字符串、数字下标，不为这些已排除的冲突添加 `val`。

| 成员归属 | 已占用的键 |
| --- | --- |
| State 公开能力 | `set`、`then`、`accessor`、`subscribe`、`collapse` |
| State 内部读取与通知协议 | `_read`、`_slice`、`_getReadProduct`、`_getCompletionReader`、`_onTodoStepsChanged` |
| 继承的 Object 成员 | `constructor`、`toString`、`toLocaleString`、`valueOf`、`hasOwnProperty`、`isPrototypeOf`、`propertyIsEnumerable`、`__proto__` |
| 继承的旧式访问器成员 | `__defineGetter__`、`__defineSetter__`、`__lookupGetter__`、`__lookupSetter__` |
| 原生转换协议 | `Symbol.toPrimitive`；其他未知 Symbol 不创建字段节点 |
| 已安装的 State 插件 | 以该实例实际安装的成员为准，例如历史插件的 `prev`；未安装时不占用该名字 |

成员清单以 [State Core](../../src/foundation/createState/core.ts)、[State 属性与调用](../../src/foundation/createState/tools/state.ts) 和对应插件的声明为准。新增成员时同步维护这里的命名边界，避免使用方靠猜测保留多余取值。

## 避免先取快照，再包装 State

```ts
const copiedTitle = state(val(title))
```

这句先读取 title 的当前值，再用普通值创建 State。新 State 保存的是这次结果，没有保留读取 title 的计算关系。若用途只是显示 title，直接传 title。

需要在多个位置复用同一来源的计算结果时，直接用 `source` 表达它和上游的关系。

```tsx
const displayTitle = source(title, value => '名称 ' + value)
return <Piv htmlProps={{ title: displayTitle }}>{displayTitle}</Piv>
```

普通标题当场格式化，动态标题在显示位置持续跟随。如果只有一个 JSX 消费者，可以直接写 `<Piv>{'名称 ' + val(title)}</Piv>`。如果计算依赖多个会变化的来源，保留在追踪作用域中对实际来源的读取，例如 `state(() => val(price) * val(quantity))`。

## 运算和判断按 JavaScript 语义执行

自动读取发生在消费者收到 Source 时。属性中的运算会更早执行，所以运算位置仍需取得实际值。

```tsx
<Piv if={enabled} />
<Piv htmlProps={{ 'data-count': count }} />

<Piv class={val(enabled) ? 'enabled' : ''} />
<Piv htmlProps={{ 'data-count': val(count) + 1 }} />
```

State 对象直接参与条件判断时，对象本身为真。当前 State 的默认隐式转换返回字符串，直接写 `count + 1` 还可能发生拼接。自动追踪与运算结果正确需要分别核对。

事件中需要的是操作当时的快照。把读取放在事件回调内，才能保存点击时的标题。业务 Effect、加载调度、尺寸记忆等动作同样在实际消费位置读取输入。

```tsx
<Piv as="button" on={{ click: () => saveTitle(val(title)) }}>保存标题</Piv>
```

值回调交付的正好是待写值，且调用方忽略返回值时，`onChange={value => checked.set(value)}` 可直接写成 `onChange={checked.set}`。公开 State 的 `set` 已绑定到实例；需要转换参数或执行其他动作时再写回调。

属性何时读取也取决于接收方。例如 `<Piv as={val(tag)} />` 在创建元素时确定标签。若需要切换不同的元素，让条件分支分别创建相应的节点。

## 审查时检查每层包装的用途

- 接收方能够消费 Source 时，是否直接传递了来源或属性节点。
- 为 UI 提供派生值的工具函数是否接收并返回 Source，使调用处无需提前取值。
- 子内容由 Piv 或透传到 Piv 的组件显示时，是否省去了重复的手动 `toJSX()`。
- 普通对象与对象 State 是否沿用相同的属性读取写法，而没有为区分身份添加多余取值或包装。
- `key` 的实际取值是否与 State 成员冲突；是否仅因理论上不能覆盖所有键，就否定了当前可直接传递的字段 State。
- `val()` 是否用于当前这一步必需的运算，或是否重复读取了同一输入。
- 派生 State 是否承担共享、缓存、业务状态或副作用职责，还是仅把来源取出后重新包装。
- 是否藏了手写 getter 或纯转发函数，导致读者必须追定义才能确认数据、条件或动作；能否直接交付原 Source、原回调，或把计算写在消费处。

组件声明和运行期写入见 [Props 与 Controller 状态](组件Props与Controller状态.md)，节点可接收的来源见 [Piv 与通用 Props](../reference/Piv.md)。真实浏览器验证见 [动态属性追踪测试](../../src/components/Piv/test/动态属性追踪.browser.test.tsx)。
