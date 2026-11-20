# joinTokens 统一值拼接

成文日期：2026-11-19。

状态：已完成。

`joinTokens(items, options?)` 接收有序输入，编译时逐项解析 Token，再按输入顺序拼接。默认使用 `'in-list'`，也可选择 `'in-sequence'` 或通过 `{ separator }` 指定分隔符。

```ts
joinTokens([tokenA, tokenB])
joinTokens([tokenA, tokenB], 'in-sequence')
joinTokens([tokenA, tokenB], { separator: ' / ' })
```

`'in-list'` 与 `{ separator: ',' }` 都输出逗号加空格。`'in-sequence'` 与 `{ separator: ' ' }` 都保留原始组成项，供 CSS Key 按方向展开和处理 `omit`。

[现有值拼接入口](../../src/style-system/pieces/token-factory/list.ts)
