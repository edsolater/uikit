# JSS 内容组织工具公约

`functions` 保存 `add`、`multiply`、`color`、`colorMix`、`oklch` 和 `translateY` 等值组合工具。普通声明及计算通过 `JSSValuable` 接受字符串、数字、`JSSValue` 对象、延迟生产器和 `undefined`。颜色描述和列表原料由各自的入口解释。[Token 设计](../../docs/Token设计.md)

## 组织表达式

纯计算工具用 [content.ts](../../content.ts) 的 `createJSSContent` 记录依赖并延迟输出。编译器按实际消费位置解析依赖。输入中的 Token 提供 CSS 变量引用，其定义、状态和注册由 Token 编译负责。

纯计算工具只处理输入、依赖与输出，不读取消费地址、不操作 AST，也不插入声明或资源。需要编译生命周期的内容各自提供对应协议，计算工具通过依赖引用这些内容。

`add(a: JSSValuable, b: JSSValuable): JSSValue` 可直接接收两个原始值。`add` 与 `multiply` 构造 `JSSValue` 对象，编译输出 CSS `calc()`，数值和单位由浏览器解释。`oklch` 接受通道、相对颜色描述或来源加调整，保留省略的相对通道。`colorMix` 保存颜色及权重的输入引用。`joinTokens` 默认生成逗号列表，空格序列保留原始顺序供方向属性拆分。

## 颜色与独立变量

`color(input)` 原样保留直接值和已有 Token，与 `oklch` 共用相对颜色描述的解析。`color(input, options)` 接受名称或变量配置，按 Token 的创建契约建立独立变量。着色 Mixin `paint` 与 `colorMix` 复用 `ColorInput`。

一次计算可以直接用于属性、变量的基础值、状态回调或修改配方。需要独立的状态或覆盖时，在定义处以 `token(value, options)` 建立变量。`modify` 的目标是 Token，表达式负责提供配方中的值。

## 资源与扩展

`JSSValue` 至少提供依赖、输出、扫描或编译中的一项能力。具名 `CSSFunction` 承担函数定义，调用返回的 `JSSValue` 通过依赖激活它。`animationName` 提供帧资源，`animationValue` 组合动画简写并保留对动画名的引用。

直接取字面量前，先用 `hasJSSContentOutput` 确认结果提供 `toCSSString`。直接调用只读取无需解析依赖的输出，返回值仍可为 `undefined`。涉及延迟输入、对象依赖或资源时，由编译器在消费位置求值。
