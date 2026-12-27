# Token 的定义与消费

本文说明怎样在声明中使用原始值、计算结果或 Token，以及怎样覆盖已有变量。[Token 设计](Token设计.md)

## 从固定值到独立变量

固定值直接写成 `'2px'`。`token('2px')` 创建一个独立变量，消费时在对应地址发布 `2px`，并以系统分配的稳定名称供属性引用。

以下示例为便于对照编译输出，给两个变量指定固定名称。

```ts
const spacing = token('2px', 'spacing')
const doubled = multiply(spacing, 2)
const adjustable = token(doubled, 'adjustable-spacing')
```

`doubled` 是 `JSSValue`，属性直接使用它时输出 `calc(var(--spacing) * 2)`。`adjustable` 将同一结果定义成独立变量，使用它的属性输出 `var(--adjustable-spacing)`，可以单独覆盖这份结果。

## 实例配置中的 set

组件的 `$styleConfig` 用同步解释函数声明输入，例如 `$gap: (value: string) => spacing.set(value)`。解释函数以 `satisfies StyleConfig<Config>` 校验。Kit 在当前实例作用域调用解释函数，`Token.set` 接收字符串、数字或样式材料，`undefined` 清除覆盖。材料由实例作用域解析为 CSS 标量。规则消费同一 Token 即可读取实例值。

字段省略或值为 undefined 时不调用解释函数。每次重新收集本次写入，未再写入的目标由 Piv 撤销覆盖并恢复默认，整份配置、字段来源与卸载均沿用原消费链；异步函数不属于这个同步解释协议。

组件在根 Piv 的 `style` 中使用 `declareTokenStyles({ loading: loadingSource, size: undefined })`。键取完整 Token 名称，Piv 逐项读取标量或 Source。显式 0 覆盖外层值，`undefined` 撤销覆盖，恢复当地定义或继承值。普通 CSS 声明对象按属性名解释。

## 继承定义与引用内容

```ts
const spacing = token('2px', { name: 'spacing' })
const doubledSpacing = token(multiply(spacing, 2), { name: 'doubled-spacing' })
const sharedSpacing = token(spacing, { name: 'shared-spacing' })
```

`sharedSpacing` 默认引用 `spacing` 并沿用地址和生命周期。新名称对应独立控制点，额外的 `state` 只加工这份新定义。

计算中的 Token 以 CSS 变量引用参与表达式。`doubledSpacing` 的基础定义读取 `spacing`，自己的地址和状态由配置给出。生产函数适用于延迟求值。

## State 与组件地址

将同一个对象传入多个 Token 即可复用变化。外层键取 Token 的完整名称或分支名，回调读取各自的基础值。

```ts
const feedback = {
  hover: base => multiply(base, 2),
  active: 4,
}
const buttonStrength = token(2, {
  name: 'button-strength',
  address: ['@layer uikit', '.Button'],
  state: feedback,
})
```

显式 `address` 固定 `default` 与 `state` 的发布位置。省略时，同一 Token 的定义在各实际消费位置分别发布。全局材料显式指定 `:root`。派生定义显式写 `address: '<scan-target-path>'` 时改用本次消费地址，即使来源固定在祖先。

公式在其发布位置读取输入。显式把公式发布在祖先时，后代继承已算好的结果。需要使用后代覆盖的输入时，直接把计算结果用于后代的属性，或在该元素的地址定义 Token。

## Modify 改变既有变量的值

`modify` 在指定位置或条件下改变同一个 Token 的值。配方接收当前 `JSSValue` 并返回 `JSSValuable`，目标仍使用原来的变量名。

编译器处理扫描后续提供的 `modify`，并按声明位置组织修改链。[Token 的定义组合与 modify](behaviors/Token的定义组合与modify.md)

## 声明与提交

`address` 指定 Token 的定义位置。变量声明、条件修改和普通属性声明都进入样式 AST。属性读取 Token 时得到 `var()` 引用。`token(undefined)` 可供外部写入，消费时提供引用，省略默认值。

正常编写直接把 Token 放入 rules 的属性内容，由架构自动定义；不手动补 declare。条件变化在自身 state 中表达，独立配置创建新 Token 并明确消费。`[token, value]` 是同一入口，rules 会把它隐式交给 declare，与手动 declare 等价；它改变的是取值归属：取值完全由自身 default、state、address 确定的 Token 被外部重新赋值时，会遮蔽原有状态与其它消费，属于调用方承担后果的底层用法。环境值的提供方声明（Context Token）是取值归属的一部分，属于正常用法。

组件在自己的 `.style.ts` 中登记规则，应用统一提交 CSS。规则登记句柄更新后由 CSSRoot 在下次提交时发布。
