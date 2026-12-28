# Tabs · 在同一区域切换面板

[组件入口](./index.ts) · [组件实现](./Component.tsx) · [输入声明](./props.ts) · [用法示例](./examples/index.ts)

## Command

| 调用或地址 | 作用 |
| --- | --- |
| `runCommand('Tabs.change', [value])` | 由必填回调 `onChange` 登记，直接调用回调 |

通用入口 `Tabs.props` 接收字段名，返回对应的 State。见 [寻址、事件与插件](../../../../docs/reference/Kit.md#从组件外执行命令)。

## Props

| 字段 | 值类型 | 说明 |
| --- | --- | --- |
| `label` 必填 | `string \| Source<string \| undefined>[]` | 标签组名称。 |
| `items` 必填 | `readonly TabsItem<Value>[]` | 可切换的标签。 |
| `value` 必填 | `Value` | 当前选中的标签值。 |
| `keepMounted` | `boolean` | 同时挂载所有面板，切换时仅隐藏非选中项。默认只挂载当前项。 |
| `onChange` 必填 | `(value: Value) => void` | 通知选择变化。 |
| `children` 必填 | `(value: Value) => JSX.Element` | 生成标签面板。 |

[公共字段](../../../../docs/reference/Kit.md#公共输入速查) · `as`、`wrapOutside`、`if`、`id`、`class`、`style`、`htmlProps`、`on`、`domRef`、`descriptionDisplay`、`ref`、`name`、`shadowProps`、`use`、`$styleConfig`

## Token

无单独导出的组件 Token。

同一块空间有几份内容、每次只想看一份时，用 Tabs。外层保存当前值，Tabs 根据这个值显示面板，并处理鼠标选择、键盘焦点和标签与面板的关联。

## 第一次使用

在已接入 [UIKitRoot](../../../../README.md#首次接入) 的页面里渲染 `<Report />`，点击“记录”查看第二份内容。

```tsx
import { Tabs, createState } from '@edsolater/uikit'

export function Report() {
  const selected = createState('summary')
  const items = [
    { value: 'summary', label: '统计说明' },
    { value: 'notes', label: '记录' },
  ]
  return (
    <Tabs label="研究结果" items={items} value={selected} onChange={selected.set}>
      {id => id === 'summary' ? '完整率为 80%' : '96 份问卷填写完整'}
    </Tabs>
  )
}
```

标签组的 `label` 帮助读屏用户辨认整组标签。每项用唯一的 `value` 对应面板，用 `label` 显示名称。方向键移动焦点，Enter 或空格确认切换。`onChange` 通知外层更新 `value`。

## 保留内容和添加操作

默认仅当前面板挂载内容。开启 `keepMounted` 后，切换时隐藏其他面板并保留其组件实例，适合有未提交输入的面板。移除条目才会释放对应内容。

每项的 `use` 可以单独给该标签接入插件。参见[普通切换](examples/panel-switching.tsx)与[可拖动标签](../../plugins/kits/flow/examples/basic.tsx)。要查找组件入口和依赖，参见[项目架构](../../../../Architecture.md)。

## 标签与面板的关联

`Tabs` 在页面的同一区域切换一组相互独立的内容。调用方提供候选、当前值、选择回调与内容工厂。

- `label` 为整组标签命名。`items` 提供顺序、唯一的 `value`、可见 `label` 与可选的 `disabled`。
- `value` 由调用方控制。`onChange` 在选择另一项时收到该项的值。面板由 `children(value)` 生成，默认只有当前面板挂载内容。
- 每个标签与面板双向关联。缺省自动生成组内 ID，也可通过公共 `id` 指定。
- Tab 键进入当前标签。方向键在启用标签之间循环移动焦点，Home 和 End 定位首尾。点击、Enter 或空格才提交切换。

见 [标签切换示例](examples/panel-switching.tsx)。
