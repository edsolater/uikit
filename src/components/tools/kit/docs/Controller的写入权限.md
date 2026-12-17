# Controller 的写入权限由谁检查？

**字段名和值类型由 TypeScript 检查，写入权限由 Kit 在执行指令时检查。** Controller 是声明式 Props 之外的指令式逃生舱。调用方通过 `ref` 或通用函数式 `children` 取得实例时，仍应自动得到准确的字段类型和业务方法签名。

## 同一字段，两种错误

[Database](../../../kits/Database/Database.prop.ts) 的 `rowKey` 接收一个从记录取出字符串标识的函数，并在[构造选项](../../../kits/Database/Database.tsx)的 `readonlyProps` 中明确禁写。假设当前实例已经通过 Props 提供了 `rowKey`，记录类型是 `{ id: string }`。

| 指令 | 检查位置 | 原因 |
| --- | --- | --- |
| `controller.props('rowKey').set(42)` | 编译时 | 数字不符合回调类型 |
| `controller.props('rowKey').set(() => row => row.id)` | 运行时 | 更新函数返回符合签名的回调，但这个字段只允许通过 Props 提供。执行 `set` 时 Kit 抛出带字段名的 `TypeError` |

## 为什么保留统一的 State 类型？

[`ControllerProps<Props>`](../../propDefinition.ts#L57) 按键返回 `State<Val<Props[Key]>>`，字段名和值类型都能从 Props 取得。能看到 `set` 方法不代表当前字段有写入权限。

要让第二条指令也在编译期报错，就要把字段模式传到 Controller 类型中，再为不同模式计算可用的方法。对于偶尔使用的指令式操作，[写入时直接指出哪个字段不允许修改](../../propDefinition.ts#L237) 已能定位错误。Kit 保留统一的 State 类型，不引入按模式区分的只读类型，也无需为此给 [KitController 增加字段协议泛型](组件定义的泛型参数.md)。

通用判断依据见[声明式输入与指令式操作](../../../../../docs/guide/类型设计.md#声明式输入与指令式操作)。
