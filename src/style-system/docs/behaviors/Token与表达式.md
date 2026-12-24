# Token 与表达式

本文以 CSS 输出和浏览器求值验证原始值、计算结果和 Token 的组合行为。[Token 的创建与复用](Token的创建与复用.md)

## 内容按其表达的含义组合

```ts
const spacing = token('2px', 'spacing')
const width = multiply(spacing, 2)
const adjustable = token(width, 'adjustable-width')
const surface = colorMix(['black', 0.5], 'white')
```

直接消费 `width` 输出 `calc(var(--spacing) * 2)`。消费 `adjustable` 额外发布一个变量，使用 `var(--adjustable-width)` 读取结果。覆盖 `--spacing` 后，两处公式都读取新的有效输入。覆盖 `--adjustable-width` 可以单独改变后者。`width` 和 `surface` 都是 `JSSValue`，可直接用于后续组合。混色在消费位置读取实际颜色与比例。

混色比例、单位、列表的逗号和空格含义不能被通用输出丢掉。合法 0 保留，空项不额外占据分隔位置。组合读取已经取得的子项结果，不为格式化再次执行业务生产函数。

## 表达式引用保留 CSS 含义

计算中的 Token 始终提供变量引用。公式按实际消费位置读取输入。

表达式依赖的是来源变量的有效 CSS 值。显式发布在祖先的公式在祖先读取输入，子元素上的覆盖适用于在子元素求值的公式。[CSS 作用域与层叠](CSS作用域与层叠.md)

CSS 函数调用和动画简写通过表达式依赖按需激活函数定义与关键帧。资源由对应内容对象处理发布与撤销。[按需资源与同名替换](按需资源与同名替换.md)

## 基础间距、外边距与尺寸吸附

`baseSpace` 和 `baseMargin` 是分别发布在 `:root` 的 JSS Token，默认均为 8px。应用可独立覆盖其中任一项。例如界面需要更多留白时，可只调大 `baseMargin`，保留组件内部使用的 `baseSpace`。

两者的尺寸状态均先缩放，再按各自的曲线吸附。small、large、xlarge 分别按 1/2、4/3、2 倍算出期望尺寸，默认基准下实际得到 4、12、16px。

`multiply(baseSpace, 2)` 读取从文档根继承的变量值，也会响应其在求值位置的 CSS 覆盖。需要按组件自己的尺寸翻倍时，可先用 `buttonToken(baseSpace)` 将尺寸状态发布到组件地址，再对得到的 `gap` 使用 `multiply(gap, 2)`。

| 用途 | 吸附函数 | 吸附曲线 |
| --- | --- | --- |
| 通用间距 | `toNearestSpace(length)` | `snapSpaceCurve` |
| 外边距 | `toNearestMargin(length)` | `snapMarginCurve` |

两条曲线分别列出候选长度，初始值均为 2、4、6、8、12、16、20、24、32、40、48、64px。覆盖基础 Token 会改变引用它的表达式。曲线中的候选长度仍是这些固定的 px 值。

浏览器按实际长度就近选择。恰好位于中点时取较大值，超出范围时取最近的端点。百分比、容器单位和混合表达式沿用所在属性的 CSS 参照关系。例如右外边距使用 `toNearestMargin('7%')` 时，包含块宽 400px 得到 32px，缩窄至 300px 后得到 20px。

`createNearest` 可用同一算法处理其他线性尺度。传入候选值 `curve: [0, 15, 45, 90]` 和单位 `unit: 'deg'` 时，29 度吸附到 15 度，30 度吸附到 45 度。

## 求值与失败

编译只求值本次实际消费的内容。单次输出中的依赖读取使用已经取得的生产结果。

`add(undefined, '4px')` 仍构造 `JSSValue`，编译时省略使用该结果的宽度声明。无需编译的混色和相对颜色可以直接读取字面量。通过 `hasJSSContentOutput` 确认输出方法后，检查颜色通道和权重的完整文本。

同一原始声明的各分支共享生产器结果，独立声明和下一次编译重新读取。具体边界见[声明求值与状态组合](声明求值与状态组合.md)。组合失败明确报错，不能把函数源码作为 CSS 或吞掉异常。

同一 Token 在混色两端出现属于共享，应能正常完成；最终递归依赖自身则明确失败，不无限展开或交付部分 CSS。合法共享不能被误判为循环。这不要求编译器穷举浏览器中所有可能的 CSS 自定义属性环。
