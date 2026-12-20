# State 历史记录插件

需要同时知道当前值和上一次生效的值时，给 `createState` 安装 `stateHistoryStack`。例如，界面可以显示筛选条件从「全部」切换到了「待处理」，而不用在页面里另存一个上次筛选值。

## 使用

```ts
import { createState, flush, stateHistoryStack, val } from '@edsolater/uikit'

const filter = createState('全部', { plugin: [stateHistoryStack] })
filter.prev // undefined

filter.set('待处理')
flush() // 在示例中显式提交本轮更新

val(filter) // '待处理'
filter.prev // '全部'
```

`prev` 是响应式 getter，类型随 State 的值推导。组件可以直接在渲染中读取它，按 Solid 的正常提交时序更新。

## 记录什么

- 直接写入、上游变化和 Promise 完成都经过同一条取值路径。初值建立起点，后续每次生效时把上一值压栈。相等判断拦下的更新、尚未完成的 Promise 和批次中未生效的中间值都不会入栈。
- 每个 State 各自保存历史。插件安装时开始监听宿主提交的完成值，首次读取之前不会消费副作用。例如 `createState(10, { compute: 3, plugin: [stateHistoryStack] })` 构造时取得 `3` 后同步覆盖为 `10`，插件从对外发布的 `10` 开始记录，`prev` 为 `undefined`。
- 历史栈留在内存中，生效的变化越多，保留的记录越多。当前只通过 `prev` 访问最近一项。

[State 使用契约](../../../docs/State%20API契约与示例.md) · [插件源码](index.ts) · [行为测试](test/状态插件与历史记录.test.ts)
