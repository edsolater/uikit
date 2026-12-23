# Token 的创建与复用

本文描述 Token 的创建参数、继承及变量发布行为。[Token 设计](../Token设计.md)

每次 `token()` 都定义一个独立变量。其基础值可直接写出，也可引用现有变量或使用 Expression。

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

state 接受快捷名对象、Map、单个条件 entry，以及这些形式的任意嵌套数组或 Iterable；按顺序展开容器，entry 的条件和值保持配对。条件只接受静态预置字符串快捷名或 StateCondition，未知字符串立即报错。新增共享预置在所属 Pieces 条件文件的映射中维护，临时自定义及原始 CSS 通过 stateCondition 对象 entry 传入；结果统一为 `Map<StateCondition, TokenStateRule>`，不把条件对象隐式转成字符串。

普通对象和数组直接作为第一个参数传入，是原始数据；名为 default、hover 的字段也不作为配置解析。特殊格式通过第二参数提供。没有 state 配置时不生成隐式空状态，见 [Token 设计的参数入口](../Token设计.md#参数入口负责输入语法)。

## 直接传入 Token 继承定义

```ts
const spacing = token('2px', 'spacing')
const localSpacing = token(spacing, { name: 'local-spacing' })
const doubled = token(multiply(spacing, 2), { name: 'doubled-spacing' })
```

localSpacing 是独立 Token，继承 spacing 的 address、state、registration 和生命周期配置，default 默认引用 spacing。追加配置覆盖同名顶层字段；state 同条件覆盖、新条件追加，显式 undefined 清除，空对象不删除已有条目。来源保持不变；名称由新对象自身提供，不继承来源名称。

直接传入 Token 时，来源状态按条件合并。生产函数用于延迟取值。表达式里的 Token 以变量引用参与计算。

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

显式 `address` 固定基础值和状态发布位置，后代按 CSS 规则继承。省略地址时，定义随各 AST 消费地址发布。多位置定义仍共享对象生命周期，`onFirstScan` 和 `onCompile` 各按对象每次编译调用一次。扫描产生的修改与声明中的修改使用同一个变量身份。

两个对象显式指定相同名称时，仍拥有各自的 JS 定义和资源，产生同名 CSS 声明时按地址和层叠决定结果。

## 可复用的是定义，不是加工历史

普通计算返回 Expression。需要独立定义的结果通过 `token()` 创建，可接收计算出的基础内容或组合后的状态。

state 可以独立定义再交给 Token，也可以直接写入配置。已定义的 Token.state 是 Map，可以直接参与嵌套组合；手动读取它使用 Map 迭代，不使用对象展开或 Object.entries。状态回调读取所属 Token 的基础内容，固定值原样保留；详细结果见 [states与条件选择.md](states与条件选择.md)。

局部条件通过根入口 stateCondition(input) 创建，直接作为对象复用。hover、active、enabled、disabled 等快捷名来自静态预置表，各自匹配，不自动互相排除，也不要求业务枚举交集。

需要明确区分返回新定义和指定位置修改时，读 [Token的定义组合与modify.md](Token的定义组合与modify.md)。
