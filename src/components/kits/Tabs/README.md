# Tabs 标签组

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
