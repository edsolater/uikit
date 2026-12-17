# Json

Json 是独立的内容展示组件，接收可序列化的值或相应的 Source。直接使用时无需提供记录集合、列或视图配置。

```tsx
import { Json } from '@edsolater/uikit'

<Json data={{ identity: 'signal', H: 0.95, k: 2.958014567574979 }} />
```

组件按 `JSON.stringify(data, null, 2)` 生成文本。传入字符串时保留 JSON 字符串的引号与转义。缩进和换行保留，长字段按容器宽度折行，复制的文本不受视觉折行影响。字体沿用全局环境。

[Database](../Database/SPEC.md) 选择 JSON 视图时直接传入原始记录。Json 独立负责序列化和排版。
