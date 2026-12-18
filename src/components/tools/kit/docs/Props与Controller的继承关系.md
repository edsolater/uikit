# 组件作者是否应该显式声明 Controller？

**应该。** 组件作者用 `KitProps` 组合业务字段，用 `interface extends` 继承 `KitController`。`Kit` 已表明基础能力由框架提供。即使 [Json](../../../kits/Json/Json.prop.ts) 没有额外的控制方法，使用方也直接引用 `JsonController`，无需写 `ControllerOf<typeof Json>`。[Field](../../../kits/Field/Field.prop.ts) 需要交付控件身份，就在自己的 Controller 上增加 `id`，沿用框架的 `props(key)`。

两条类型关系都要明确。以 Json 为例：

| 声明 | 必须知道的类型 | 解决的问题 |
| --- | --- | --- |
| `JsonProps` 使用 `KitProps` | `props: { data: unknown }`、`controller: JsonController` | 让补充声明识别业务字段，ref 和函数式 children 取得实例类型 |
| `JsonController` 继承 `KitController` | `props: JsonProps` | 让 `props(key)` 检查字段名并按字段确定 State 的值类型 |

这两条引用构成类型循环。两端已有名字，TypeScript 可以直接引用它们。运行时 Kit 为每个实例创建一个 Controller，`ref` 接收的就是它。无需为消除类型循环重新组织实例创建过程。
