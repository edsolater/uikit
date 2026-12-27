# Token 的创建与复用

本文描述 Token 的创建参数、继承及变量发布行为。[Token 设计](../Token设计.md)

每次 `token()` 都定义一个独立变量。其基础值可直接写出，也可引用现有变量或使用计算结果。

## 创建参数统一为一份定义

```ts
token('2px')
token('2px', 'spacing')
token(2, {
  name: 'strength',
  state: { hover: base => multiply(base, 2), active: 4 },
})
```

第一个参数是基础内容，第二个参数是配置；状态统一放在配置的 state 中。可选项可以未提供，后续流程消费 [Token 统一参数](../Token设计.md#argument-parser-的统一结果)。

`state` 接受对象，外层键取完整名称或 `cases` 定义的分支名。完整名称可以接收单值或内层映射。分支名接收单值或回调。

普通对象和数组直接作为第一个参数传入，是原始数据；名为 default、hover 的字段也不作为配置解析。特殊格式通过第二参数提供。没有 state 配置时不生成隐式空状态，见 [Token 设计的参数入口](../Token设计.md#参数入口负责输入语法)。

## 直接传入 Token 继承定义

```ts
const spacing = token('2px', 'spacing')
const localSpacing = token(spacing, { name: 'local-spacing' })
const doubled = token(multiply(spacing, 2), { name: 'doubled-spacing' })
```

`localSpacing` 继承地址、注册和生命周期配置，默认引用 `spacing` 的结果。新定义独立命名，可追加自身的 `state` 和 `cases`。

来源的选择表达式通过变量引用继续生效。生产函数用于延迟取值。表达式里的 Token 以变量引用参与计算。

## 显式名称与自动名称

公开控制点可提供语义名称，匿名 Token 自动命名。生成器有语义 `prefixName` 时，名称由前缀与自动编号组成。新定义使用自己的名称。[命名约定](../样式系统命名.md#token-的语义名称与自动名称)

```ts
const source = token('red', { name: 'brand-color' })
const local = token(source, { name: 'local' })
// 完整名为 local，内容继续引用 brand-color。
const buttonToken = createNewTokenGenerator({
  prefixName: 'button',
  address: '.Button',
})
const buttonColor = buttonToken(source)
const rawColor = buttonToken('blue')
// 两个生成结果各自名为 button-<自动编号>，不拼接 brand-color。
```

自动编号机制保留；内部名称不含 CSS 双连字符，CSS variable 输出为 `--${name}`，不约定自动编号格式。

生成器调用处不能传名称字符串或指定 name、address；地址只由生成器配置决定，未配置时随消费位置发布，不继承来源地址。JS 变量名表达业务含义供人阅读，CSS 名称用于映射、测试定位和调试追溯。验证见 [Token 创建行为](../../token/core.test.ts) 与 [生成器行为](../../token/tools/createNewTokenGenerator.test.ts)。

## 消费时发布变量

每个 `token()` 结果都拥有变量身份。`token('2px')` 被消费时发布默认值 `2px`，消费者取得 `var()` 引用。两个独立匿名 Token 即使初始值相同，名称与覆盖也各自独立。同一对象在多个声明位置使用时仍使用同一名称。未使用的 Token 省略发布，缺少默认值的变量只提供适用的状态、注册或外部写入入口。

显式 `address` 固定基础值和状态发布位置，后代按 CSS 规则继承。省略地址时，定义随各 AST 消费地址发布。派生定义默认继承来源地址，显式指定 `'<scan-target-path>'` 时改用本次完整消费路径。多位置定义仍共享对象生命周期，`onFirstScan` 和 `onCompile` 各按对象每次编译调用一次。扫描产生的修改与声明中的修改使用同一个变量身份。

完整名称和分支名共用一个名称空间。创建时整组检查，任何重名都会抛错。各区域给同一个 Token 赋值，值由 CSS 层叠决定。

## 可复用的是定义，不是加工历史

普通计算返回 `JSSValue`。需要单独控制计算出的基础值或附加组合状态时，用 `token()` 定义独立变量。

复用变化时保存 `state` 输入对象。定义结果只保留表达式和依赖。回调读取所属 Token 的基础材料，详见 [状态与条件选择](states与条件选择.md)。

`stateCondition(input)` 用于规则地址。需要让后代读取局部条件时，在相应地址提供环境值。

需要明确区分返回新定义和指定位置修改时，读 [Token的定义组合与modify.md](Token的定义组合与modify.md)。
