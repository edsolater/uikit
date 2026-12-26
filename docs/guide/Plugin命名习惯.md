# Plugin 命名习惯

入口用能力本身的名字。把配置后的能力存为变量时，在名称末尾加一个 `_`。这条后缀约定适用于整个 UIKit，表示**已配置**。即使没有重名也保留它。普通变量遇到重名时，用职责或作用范围区分。

## 从用途选择入口名

- 赋予宿主某种能力，优先用形容词，如 `clickable`、`focusable`、`draggable`。
- 表达独立功能或实体，优先用名词或名词短语，如 `navigation`、`popover`、`dragGesture`。
- 单个插件和多角色组合都按用途命名，无需添加 `let`、`use` 或 `create…Plugins` 来标记身份。`createInactivePlugin` 和 `createInactivePlugins` 用来定义插件。

先查 [Plugin 能力索引](../reference/PluginIndex.md)，再决定是否需要新能力。

## 配置前后怎样命名

| 对象 | 示例 | 如何识别 |
| --- | --- | --- |
| 可调用的入口 | `navigation` | 还可以传入配置，创建独立实例 |
| 完整配置结果 | `navigation_` | 可以读取 `.plugin` 和 `.controller` |
| 取出的插件 | `clickable_` | 可以直接交给宿主的 `use` |
| 配置后的角色集合 | `popover_` | 选取 `.trigger` 或 `.body` 交给相应宿主 |
| Controller 及成员 | `navigationController`、`current`、`next` | 按控制对象、状态或动作命名，保持原有含义 |

`_` 说明配置已经完成。配置采用默认值时也一样。变量用 `const` 还是 `let` 由是否重新赋值决定。配置参数、普通返回值、状态和控制方法不因参与配置而加后缀。

## 在模板内使用

**按配置位置选择写法。** 组件逻辑和插件内部统一用 `configPlugin` 配置单个插件或多角色组合。采用默认配置也一样，例如 `const clickable_ = configPlugin(clickable)`。保存结果时，可以保留完整结果，也可以解构出插件和控制器。

只有在 JSX 的 `use` 属性里内联配置时，才直接调用插件，例如 `<Card use={clickable()} />`。普通对象里的 `use` 字段仍写 `addProps({ use: configPlugin(fixed) })`。

```tsx
const { plugin: navigation_, controller } = configPlugin(navigation, {
  items: ['首页', '文档'],
})
const clickable_ = configPlugin(clickable, { onClick: controller.next })

return (
  <Flex use={navigation_}>
    <Card use={clickable_}>下一项</Card>
    <Text>{controller.current}</Text>
  </Flex>
)
```

同一作用域里有多个同类实例时，用角色区分，如 `summaryFlow_` 和 `notesFlow_`。后缀只写一次。

## 保留协议字段

解构时给局部变量起名，保留 `plugin`、`plugins`、`controller` 和各角色的字段名。组合中的每个角色已经配置好，直接交给 `use`。

```tsx
const { plugins: popover_, controller } = configPlugin(popover)

return (
  <>
    <Button use={popover_.trigger}>打开说明</Button>
    <Card use={popover_.body}>
      <Button onClick={() => controller.hidePopover()}>关闭</Button>
    </Card>
  </>
)
```

State 插件也遵循同一约定。例如 `const history_ = stateHistoryStack.withConfig()`。State 的安装入口见 [State 插件](../../src/foundation/createState/plugins/README.md)。

## DOM 身份

插件定义中的 `name` 决定宿主的 `data-plugin`，局部变量的后缀不进入 DOM。组合中的每个角色分别声明身份。名称非空且不含空白字符，选择器按实际拼写匹配，如 `[data-plugin~="popover-trigger"]`。

参见 [Plugin 使用参考](../reference/Plugin.md) 和 [Plugin 样式与身份](../style/Plugin设计.md)。
