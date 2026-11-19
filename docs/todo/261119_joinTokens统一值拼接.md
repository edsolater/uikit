# joinTokens 统一值拼接

成文日期：2026-11-19。

状态：待办。

`valueList()` 和 `valueSequence()` 都按输入顺序解析各项，再拼成一个 Token 的 CSS 输出。两者分别使用逗号和空格。后续用一个 `joinTokens()` 接收有序输入，由 `operator` 指定分隔符。

```ts
joinTokens([tokenA, tokenB], { operator: ',' })
joinTokens([tokenA, tokenB], { operator: ' ' })
```

实现时保留输入顺序与 Token 的延迟取值。CSS Key 仍可在拼接前取得原始组成项，用于按方向展开和处理 `omit`。

[现有值拼接入口](../../src/style-system/pieces/token-factory/list.ts)
